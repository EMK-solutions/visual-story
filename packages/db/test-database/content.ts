import type pg from 'pg';

import { createAccount } from './database';

/** One presentation with a row in each table that follows it. */
export interface Content {
  workspaceId: string;
  /** The id of the row in each table. */
  ids: Record<ContentTable, string>;
}

export const EDITABLE_TABLES = ['presentations', 'smart_list_sources', 'slides', 'voice_configs'] as const;
export type EditableTable = (typeof EDITABLE_TABLES)[number];
export type ContentTable = EditableTable | 'published_presentations' | 'presentation_views';

/** Runs an insert that ends with `returning id`. */
async function insertRow(client: pg.Client, sql: string, values: unknown[]): Promise<string> {
  const { rows } = await client.query<{ id: string }>(sql, values);
  const id = rows[0]?.id;
  if (id === undefined) throw new Error('The insert gave no id');
  return id;
}

export async function addPresentation(client: pg.Client, workspaceId: string, authorId: string): Promise<string> {
  return insertRow(
    client,
    'insert into public.presentations (workspace_id, created_by_user_id) values ($1, $2) returning id',
    [workspaceId, authorId],
  );
}

export async function addList(client: pg.Client, workspaceId: string, presentationId: string | null): Promise<string> {
  return insertRow(
    client,
    "insert into public.smart_list_sources (workspace_id, presentation_id, name) values ($1, $2, 'List') returning id",
    [workspaceId, presentationId],
  );
}

export async function addSlide(client: pg.Client, presentationId: string): Promise<string> {
  return insertRow(client, 'insert into public.slides (presentation_id) values ($1) returning id', [presentationId]);
}

export async function addVoice(client: pg.Client, presentationId: string): Promise<string> {
  return insertRow(
    client,
    "insert into public.voice_configs (presentation_id, voice_id) values ($1, 'voice') returning id",
    [presentationId],
  );
}

export async function publish(client: pg.Client, presentationId: string): Promise<string> {
  return insertRow(
    client,
    `insert into public.published_presentations (presentation_id, share_id, password)
     values ($1, gen_random_uuid()::text, 'secret') returning id`,
    [presentationId],
  );
}

export async function addView(client: pg.Client, publishedId: string): Promise<string> {
  return insertRow(client, 'insert into public.presentation_views (published_id) values ($1) returning id', [publishedId]);
}

export async function addContent(client: pg.Client, workspaceId: string, authorId: string): Promise<Content> {
  const presentationId = await addPresentation(client, workspaceId, authorId);
  const publishedId = await publish(client, presentationId);
  return {
    workspaceId,
    ids: {
      presentations: presentationId,
      smart_list_sources: await addList(client, workspaceId, presentationId),
      slides: await addSlide(client, presentationId),
      voice_configs: await addVoice(client, presentationId),
      published_presentations: publishedId,
      presentation_views: await addView(client, publishedId),
    },
  };
}

export interface PersonWithWorkspace {
  id: string;
  workspaceId: string;
  tenantId: string;
}

export interface PersonalAccess {
  workspace_id: string;
  tenant_id: string;
  workspace_role: string;
  organization_role: string | null;
}

/** Opens the workspace as this person, as the apps do. Unlike `actingAs` it keeps what it creates. */
export async function openPersonalAccess(client: pg.Client, personId: string): Promise<PersonalAccess> {
  await client.query('begin');
  try {
    await client.query(
      "select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)",
      [personId, JSON.stringify({ role: 'authenticated', sub: personId })],
    );
    await client.query('set local role authenticated');
    const { rows } = await client.query<PersonalAccess>('select * from public.ensure_personal_access()');
    const access = rows[0];
    if (access === undefined || rows.length > 1) throw new Error(`Expected one row, got ${rows.length}`);
    await client.query('commit');
    return access;
  } catch (error) {
    await client.query('rollback');
    throw error;
  }
}

/** A new person with a workspace of the own. */
export async function addPersonWithWorkspace(client: pg.Client): Promise<PersonWithWorkspace> {
  const id = await createAccount(client);
  const access = await openPersonalAccess(client, id);
  return { id, workspaceId: access.workspace_id, tenantId: access.tenant_id };
}

/** A new person who is only in this workspace. */
export async function addToWorkspace(client: pg.Client, workspaceId: string, role: 'member' | 'guest'): Promise<string> {
  const id = await createAccount(client);
  await client.query('insert into public.workspace_members (workspace_id, user_id, role) values ($1, $2, $3)', [
    workspaceId,
    id,
    role,
  ]);
  return id;
}
