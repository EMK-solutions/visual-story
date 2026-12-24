import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  addContent,
  addList,
  addPersonWithWorkspace,
  addPresentation,
  addSlide,
  addToWorkspace,
  addView,
  addVoice,
  EDITABLE_TABLES,
  publish,
  type Content,
  type ContentTable,
  type EditableTable,
  type PersonWithWorkspace,
} from './content';
import { actingAs, createAccount, createTestDatabase, errorCode, type TestDatabase } from './database';

const NOT_ALLOWED = '42501';
const FOREIGN_KEY = '23503';
const CONTENT_TABLES: ContentTable[] = [...EDITABLE_TABLES, 'published_presentations', 'presentation_views'];

/** A change that is allowed for a person who may edit. */
const CHANGES: Record<EditableTable | 'published_presentations', string> = {
  presentations: "name = 'New'",
  smart_list_sources: "name = 'New'",
  slides: "content = 'New'",
  voice_configs: "voice_id = 'new'",
  published_presentations: 'allow_embed = false',
};

let database: TestDatabase;
let client: pg.Client;
/** Admin of workspace A. */
let ann: PersonWithWorkspace;
/** Somebody with a workspace of the own. */
let ben: PersonWithWorkspace;
/** Member, guest, and only an owner of the organization of A. */
let max: string;
let gus: string;
let olga: string;
let byAnn: Content;
let byMax: Content;
let byBen: Content;
/** A presentation in A without a voice and not published, because both exist once for a presentation. */
let bareId: string;

beforeAll(async () => {
  database = await createTestDatabase();
  client = await database.connect();
  ann = await addPersonWithWorkspace(client);
  ben = await addPersonWithWorkspace(client);
  max = await addToWorkspace(client, ann.workspaceId, 'member');
  gus = await addToWorkspace(client, ann.workspaceId, 'guest');
  olga = await createAccount(client);
  await client.query("insert into public.tenant_members (tenant_id, user_id, role) values ($1, $2, 'owner')", [
    ann.tenantId,
    olga,
  ]);
  byAnn = await addContent(client, ann.workspaceId, ann.id);
  byMax = await addContent(client, ann.workspaceId, max);
  byBen = await addContent(client, ben.workspaceId, ben.id);
  bareId = await addPresentation(client, ann.workspaceId, ann.id);
});

afterAll(async () => {
  await database?.drop();
});

function as<T>(personId: string, work: () => Promise<T>): Promise<T> {
  return actingAs(client, 'authenticated', personId, work);
}

/** How many of these rows a statement touches. */
async function touched(statement: string, ...ids: string[]): Promise<number | null> {
  return (await client.query(`${statement} where id = any ($1)`, [ids])).rowCount;
}

const read = (table: ContentTable, ...ids: string[]): Promise<number | null> => touched(`select from public.${table}`, ...ids);
const remove = (table: ContentTable, ...ids: string[]): Promise<number | null> => touched(`delete from public.${table}`, ...ids);
const change = (table: keyof typeof CHANGES, ...ids: string[]): Promise<number | null> =>
  touched(`update public.${table} set ${CHANGES[table]}`, ...ids);

/** Adds a row to workspace A. */
function create(table: keyof typeof CHANGES, personId: string): Promise<string> {
  switch (table) {
    case 'presentations':
      return addPresentation(client, ann.workspaceId, personId);
    case 'smart_list_sources':
      return addList(client, ann.workspaceId, bareId);
    case 'slides':
      return addSlide(client, bareId);
    case 'voice_configs':
      return addVoice(client, bareId);
    case 'published_presentations':
      return publish(client, bareId);
  }
}

async function expectAllRights(table: keyof typeof CHANGES, personId: string): Promise<void> {
  const ids = [byAnn.ids[table], byMax.ids[table]];
  await as(personId, async () => {
    expect(await read(table, ...ids)).toBe(2);
    expect(await change(table, ...ids)).toBe(2);
    expect(await errorCode(() => create(table, personId))).toBeNull();
    expect(await remove(table, ...ids)).toBe(2);
  });
}

async function expectNoChange(table: keyof typeof CHANGES, personId: string): Promise<void> {
  expect(await errorCode(() => create(table, personId))).toBe(NOT_ALLOWED);
  expect(await change(table, byAnn.ids[table])).toBe(0);
  expect(await remove(table, byAnn.ids[table])).toBe(0);
}

/** Olga is only an owner of the organization, Ben a stranger who sees only what is his own. */
async function expectClosedOutside(table: keyof typeof CHANGES): Promise<void> {
  await as(olga, async () => {
    expect((await client.query(`select from public.${table}`)).rowCount).toBe(0);
    await expectNoChange(table, olga);
  });
  await as(ben.id, async () => {
    const { rows } = await client.query<{ id: string }>(`select id from public.${table}`);
    expect(rows).toEqual([{ id: byBen.ids[table] }]);
    expect(await read(table, byAnn.ids[table])).toBe(0);
    await expectNoChange(table, ben.id);
  });
}

async function expectNothingForAnon(table: keyof typeof CHANGES): Promise<void> {
  await actingAs(client, 'anon', null, async () => {
    const id = byAnn.ids[table];
    expect(await errorCode(() => read(table, id))).toBe(NOT_ALLOWED);
    expect(await errorCode(() => create(table, ann.id))).toBe(NOT_ALLOWED);
    expect(await errorCode(() => change(table, id))).toBe(NOT_ALLOWED);
    expect(await errorCode(() => remove(table, id))).toBe(NOT_ALLOWED);
  });
}

describe.each(EDITABLE_TABLES)('%s', (table) => {
  it('is open for an admin and a member, also what the other one made', async () => {
    await expectAllRights(table, ann.id);
    await expectAllRights(table, max);
  });

  it('is only readable for a guest', async () => {
    await as(gus, async () => {
      expect(await read(table, byAnn.ids[table], byMax.ids[table])).toBe(2);
      await expectNoChange(table, gus);
    });
  });

  it('is closed for an owner of the organization and for a stranger', async () => {
    await expectClosedOutside(table);
  });

  it('is closed without a person', async () => {
    await expectNothingForAnon(table);
  });
});

describe('published_presentations', () => {
  it('is open for an admin and a member', async () => {
    await expectAllRights('published_presentations', ann.id);
    await expectAllRights('published_presentations', max);
  });

  it('shows no row, and so no password, to a guest', async () => {
    await as(gus, async () => {
      expect((await client.query('select from public.published_presentations')).rowCount).toBe(0);
      await expectNoChange('published_presentations', gus);
    });
  });

  it('is closed for an owner of the organization and for a stranger', async () => {
    await expectClosedOutside('published_presentations');
  });

  it('is closed without a person', async () => {
    await expectNothingForAnon('published_presentations');
  });

  it('lets nobody set the number of views', async () => {
    await as(ann.id, async () => {
      expect(await errorCode(() => client.query('update public.published_presentations set view_count = 1000'))).toBe(NOT_ALLOWED);
    });
  });
});

describe('presentation_views', () => {
  it('is readable for everybody in the workspace, and nobody adds a row', async () => {
    for (const person of [ann.id, max, gus]) {
      await as(person, async () => {
        expect(await read('presentation_views', byAnn.ids.presentation_views)).toBe(1);
        expect(await errorCode(() => addView(client, byAnn.ids.published_presentations))).toBe(NOT_ALLOWED);
      });
    }
    await as(ben.id, async () => {
      expect(await read('presentation_views', byAnn.ids.presentation_views)).toBe(0);
    });
    await actingAs(client, 'anon', null, async () => {
      expect(await errorCode(() => read('presentation_views', byAnn.ids.presentation_views))).toBe(NOT_ALLOWED);
      expect(await errorCode(() => addView(client, byAnn.ids.published_presentations))).toBe(NOT_ALLOWED);
    });
  });

  it('takes a row from the server', async () => {
    await actingAs(client, 'service_role', null, async () => {
      expect(await errorCode(() => addView(client, byAnn.ids.published_presentations))).toBeNull();
    });
  });
});

describe('the workspace and the author of a row', () => {
  it('needs the person who creates a presentation as its author', async () => {
    await as(max, async () => {
      expect(await errorCode(() => addPresentation(client, ann.workspaceId, ann.id))).toBe(NOT_ALLOWED);
    });
  });

  it('never change, not even to the present value', async () => {
    await as(ann.id, async () => {
      for (const column of ['workspace_id', 'created_by_user_id', 'id']) {
        const same = `update public.presentations set ${column} = ${column}`;
        expect(await errorCode(() => touched(same, byAnn.ids.presentations)), column).toBe(NOT_ALLOWED);
      }
      expect(
        await errorCode(() =>
          client.query('update public.presentations set workspace_id = $1 where id = $2', [
            ben.workspaceId,
            byAnn.ids.presentations,
          ]),
        ),
      ).toBe(NOT_ALLOWED);
      const sameWorkspace = 'update public.smart_list_sources set workspace_id = workspace_id';
      expect(await errorCode(() => touched(sameWorkspace, byAnn.ids.smart_list_sources))).toBe(NOT_ALLOWED);
    });
  });

  it.each(['slides', 'voice_configs', 'published_presentations'] as const)('never change through another presentation: %s', async (table) => {
    await as(ann.id, async () => {
      for (const column of ['presentation_id', 'id']) {
        const same = `update public.${table} set ${column} = ${column}`;
        expect(await errorCode(() => touched(same, byAnn.ids[table])), column).toBe(NOT_ALLOWED);
      }
    });
  });

  it('are the same for a list and its presentation', async () => {
    await as(ben.id, async () => {
      expect(await errorCode(() => addList(client, ben.workspaceId, byAnn.ids.presentations))).toBe(FOREIGN_KEY);
      expect(await errorCode(() => addList(client, ben.workspaceId, null))).toBeNull();
    });
  });
});

describe('content', () => {
  it('cannot be emptied with truncate, which no policy stops', async () => {
    await as(ann.id, async () => {
      for (const table of [...CONTENT_TABLES, 'exports']) {
        expect(await errorCode(() => client.query(`truncate public.${table} cascade`)), table).toBe(NOT_ALLOWED);
      }
    });
  });

  it('follows the role of a person at once', async () => {
    const mia = await addToWorkspace(client, ann.workspaceId, 'member');
    const id = byAnn.ids.presentations;
    expect(await as(mia, () => change('presentations', id))).toBe(1);

    await client.query("update public.workspace_members set role = 'guest' where user_id = $1", [mia]);
    expect(await as(mia, () => change('presentations', id))).toBe(0);
    expect(await as(mia, () => read('presentations', id))).toBe(1);

    await client.query('delete from public.workspace_members where user_id = $1', [mia]);
    for (const table of CONTENT_TABLES) {
      expect(await as(mia, () => read(table, byAnn.ids[table])), table).toBe(0);
    }
  });

  it('goes with its workspace', async () => {
    const eve = await addPersonWithWorkspace(client);
    const content = await addContent(client, eve.workspaceId, eve.id);
    await client.query('delete from public.workspaces where id = $1', [eve.workspaceId]);
    for (const table of CONTENT_TABLES) {
      expect(await read(table, content.ids[table]), table).toBe(0);
    }
  });

  it('goes with its presentation', async () => {
    await as(ann.id, async () => {
      expect(await remove('presentations', byAnn.ids.presentations)).toBe(1);
    });
    const content = await addContent(client, ann.workspaceId, ann.id);
    await client.query('delete from public.presentations where id = $1', [content.ids.presentations]);
    for (const table of CONTENT_TABLES) {
      expect(await read(table, content.ids[table]), table).toBe(0);
    }
  });
});

describe('exports', () => {
  const addExport = (personId: string): Promise<pg.QueryResult> =>
    client.query('insert into public.exports (user_id) values ($1)', [personId]);

  it('belong to one person, who adds and reads them', async () => {
    await addExport(ann.id);
    await as(max, async () => {
      expect(await errorCode(() => addExport(max))).toBeNull();
      expect(await errorCode(() => addExport(ann.id))).toBe(NOT_ALLOWED);
      expect((await client.query('select user_id from public.exports')).rows).toEqual([{ user_id: max }]);
      expect(await errorCode(() => client.query("update public.exports set status = 'done'"))).toBe(NOT_ALLOWED);
      expect(await errorCode(() => client.query('delete from public.exports'))).toBe(NOT_ALLOWED);
    });
    await actingAs(client, 'anon', null, async () => {
      expect(await errorCode(() => client.query('select from public.exports'))).toBe(NOT_ALLOWED);
    });
  });
});
