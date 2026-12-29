import type { SupabaseClient } from '@supabase/supabase-js';
import { jsonText } from '../files';
import { StaleStoryError, type NewVersionContent, type StoryStore } from './types';

/**
 * Storyboards in the tables `stories` and `story_versions`. The client is that of the person, so the rules of the
 * database decide what may be read and changed; the filter by workspace says which stories are meant.
 */

export interface StoryOwner {
  client: SupabaseClient;
  workspaceId: string;
  userId: string;
}

const UNIQUE_VIOLATION = '23505';
/** The studio lists at most this many, the latest first. */
const MAX_LISTED = 500;

/** Throws the code of an error of the database. Its text may hold content, so it stays out of the log. */
export function failOn(error: { code?: string } | null, what: string): void {
  if (error !== null) throw new Error(`${what}: ${error.code || 'no answer'}`);
}

const parsed = (text: string | null): unknown => (text === null ? null : JSON.parse(text));
const textOf = (value: unknown): string | null => (value === null || value === undefined ? null : jsonText(value));
const rowOf = ({ version, content }: NewVersionContent) => ({
  version_id: version.id,
  answer: content.answer,
  project: parsed(content.project),
  prompt: parsed(content.prompt),
});

/** The row id of a story of this workspace; null when there is none. */
export async function storyRowId({ client, workspaceId }: StoryOwner, id: string): Promise<string | null> {
  const { data, error } = await client.from('stories').select('id').eq('workspace_id', workspaceId).eq('slug', id).maybeSingle<{ id: string }>();
  failOn(error, 'stories were not read');
  return data?.id ?? null;
}

export function databaseStore(owner: StoryOwner): StoryStore {
  const { client, workspaceId, userId } = owner;
  const rowIdOf = async (id: string): Promise<string> => {
    const rowId = await storyRowId(owner, id);
    if (rowId === null) throw new Error('The story is gone');
    return rowId;
  };
  return {
    async create(stored) {
      const { error } = await client.from('stories').insert({ workspace_id: workspaceId, slug: stored.id, name: stored.name, document: stored, created_by_user_id: userId });
      if (error?.code === UNIQUE_VIOLATION) return false;
      failOn(error, 'the story was not created');
      return true;
    },

    async read(id) {
      const { data, error } = await client
        .from('stories')
        .select('document, revision')
        .eq('workspace_id', workspaceId)
        .eq('slug', id)
        .maybeSingle<{ document: unknown; revision: number }>();
      failOn(error, 'the story was not read');
      return data;
    },

    async readTime(id) {
      const { data, error } = await client
        .from('stories')
        .select('at:document->>updatedAt')
        .eq('workspace_id', workspaceId)
        .eq('slug', id)
        .maybeSingle<{ at: string | null }>();
      failOn(error, 'the story was not read');
      return data?.at ?? null;
    },

    async readAll() {
      const { data, error } = await client
        .from('stories')
        .select('id:slug, document')
        .eq('workspace_id', workspaceId)
        .order('updated_at', { ascending: false })
        .limit(MAX_LISTED)
        .returns<{ id: string; document: unknown }[]>();
      failOn(error, 'the stories were not read');
      return data ?? [];
    },

    async save(stored, { revision }, added) {
      const { data, error } = await client.rpc('save_story', {
        p_story_id: await rowIdOf(stored.id),
        p_revision: revision,
        p_name: stored.name,
        p_document: stored,
        p_versions: added.map(rowOf),
      });
      failOn(error, 'the story was not saved');
      if (data !== true) throw new StaleStoryError();
    },

    async readVersion(id, version) {
      const { data, error } = await client
        .from('story_versions')
        .select('answer, project, prompt')
        .eq('story_id', await rowIdOf(id))
        .eq('version_id', version.id)
        .maybeSingle<{ answer: string; project: unknown; prompt: unknown }>();
      failOn(error, 'the version was not read');
      return data === null ? { answer: null, project: null, prompt: null } : { answer: data.answer, project: textOf(data.project), prompt: textOf(data.prompt) };
    },

    async removeVersions(id, versions) {
      const ids = versions.map((version) => version.id);
      const { error } = await client.from('story_versions').delete().eq('story_id', await rowIdOf(id)).in('version_id', ids);
      failOn(error, 'the versions were not deleted');
    },
  };
}
