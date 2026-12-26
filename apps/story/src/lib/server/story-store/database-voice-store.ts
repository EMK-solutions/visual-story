import { failOn, storyRowId, type StoryOwner } from './database-store';
import { StaleStoryError } from './types';
import type { VoiceStore } from './voice-types';

/** A voice in the tables `story_voices` and `story_recording_words`, its sounds in the private bucket `story-sounds`. */
export const SOUND_BUCKET = 'story-sounds';
const SOUND_TYPE = 'audio/wav';
const UNIQUE_VIOLATION = '23505';
const NOT_FOUND = [400, 404];

const statusOf = (error: object): number | undefined => ('status' in error && typeof error.status === 'number' ? error.status : undefined);

/** The storage says 400 with `Duplicate` or 409, depending on its version. */
const isTaken = (error: object): boolean => statusOf(error) === 409 || ('statusCode' in error && String(error.statusCode) === '409');

/** The folder of a story in the bucket. The rules of the storage read the workspace from it. */
export const soundFolder = ({ workspaceId }: StoryOwner, rowId: string): string => `${workspaceId}/${rowId}`;

/** The sound under this path; null when there is none. */
export async function downloadSound({ client }: StoryOwner, path: string): Promise<Uint8Array | null> {
  const { data, error } = await client.storage.from(SOUND_BUCKET).download(path);
  if (error !== null) {
    if (NOT_FOUND.includes(statusOf(error) ?? 0)) return null;
    throw new Error('the sound was not read');
  }
  return new Uint8Array(await data.arrayBuffer());
}

/** Null when there is no such story in the workspace. */
export async function databaseVoiceStore(owner: StoryOwner, id: string): Promise<VoiceStore | null> {
  const { client } = owner;
  const rowId = await storyRowId(owner, id);
  if (rowId === null) return null;
  const soundPath = (recordingId: string): string => `${soundFolder(owner, rowId)}/${recordingId}.wav`;
  return {
    async read() {
      const { data, error } = await client.from('story_voices').select('document, revision').eq('story_id', rowId).maybeSingle<{ document: unknown; revision: number }>();
      failOn(error, 'the voice was not read');
      return data;
    },
    async save(document, revision) {
      if (revision === null) {
        const { error } = await client.from('story_voices').insert({ story_id: rowId, document });
        if (error?.code === UNIQUE_VIOLATION) throw new StaleStoryError();
        return failOn(error, 'the voice was not saved');
      }
      const { data, error } = await client.from('story_voices').update({ document, revision: revision + 1 }).eq('story_id', rowId).eq('revision', revision).select('story_id');
      failOn(error, 'the voice was not saved');
      if (data?.length !== 1) throw new StaleStoryError();
    },
    async readWords(recordingIds) {
      if (recordingIds.length === 0) return new Map();
      const { data, error } = await client
        .from('story_recording_words')
        .select('recording_id, words')
        .eq('story_id', rowId)
        .in('recording_id', [...recordingIds])
        .returns<{ recording_id: string; words: unknown }[]>();
      failOn(error, 'the words were not read');
      return new Map((data ?? []).map((row) => [row.recording_id, row.words]));
    },
    async saveWords(recordingId, words) {
      const removed = await client.from('story_recording_words').delete().eq('story_id', rowId).eq('recording_id', recordingId);
      failOn(removed.error, 'the words were not saved');
      const { error } = await client.from('story_recording_words').insert({ story_id: rowId, recording_id: recordingId, words });
      failOn(error, 'the words were not saved');
    },
    readSound: (recordingId) => downloadSound(owner, soundPath(recordingId)),
    async saveSound(recordingId, sound) {
      const { error } = await client.storage.from(SOUND_BUCKET).upload(soundPath(recordingId), new Blob([sound as BlobPart], { type: SOUND_TYPE }), { contentType: SOUND_TYPE });
      if (error === null) return true;
      if (isTaken(error)) return false;
      throw new Error('the sound was not saved');
    },
    async remove(recordingIds) {
      if (recordingIds.length === 0) return;
      await Promise.all([
        client.from('story_recording_words').delete().eq('story_id', rowId).in('recording_id', [...recordingIds]),
        client.storage.from(SOUND_BUCKET).remove(recordingIds.map(soundPath)),
      ]).catch(() => undefined);
    },
  };
}
