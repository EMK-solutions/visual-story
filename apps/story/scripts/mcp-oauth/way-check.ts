/**
 * The checks of `trial.ts --way`: two people use a running app from an outside app, from the log-in to *Disconnect*.
 * The pictures come from stored answers, so no model is called.
 */
import { KEY_FRAMES_FIXTURES, KEY_FRAMES_SCENES_FIXTURE } from '@visual-flow/story-core';
import { callTools, statusOfMcp, type AppFact, type ToolCaller } from './app-check';

/** The apps, by their names in Supabase. */
export type WayApp = 'Claude Code' | 'Codex';

export interface WayTokens {
  token: string;
  renewalToken: string;
}

export interface WayPerson {
  /** Asks for the app, says yes as the person, and gets its tokens. */
  connect(app: WayApp): Promise<WayTokens & { /** Whether the person was asked. */ wasAsked: boolean }>;
  renew(app: WayApp, tokens: WayTokens): Promise<WayTokens>;
  disconnect(app: WayApp): Promise<void>;
}

export interface WayCheck {
  /** The address of the MCP endpoint. */
  serverUrl: string;
  ann: WayPerson;
  ben: WayPerson;
}

type Fields = Record<string, unknown>;

const { segments, scenes, answer: WHOLE } = KEY_FRAMES_SCENES_FIXTURE;
const SCENES = scenes.map(({ title, description, first, last }) => ({
  title,
  shows: description,
  speech: segments.slice(first - 1, last).map(({ text }) => text).join(' '),
}));
const GOOD_ANSWER = JSON.stringify(WHOLE);
/** No hint on p2: it builds, with one fault. */
const FAULTY_ANSWER = JSON.stringify({ ...WHOLE, snapshots: (WHOLE.snapshots as Fields[]).map((shot) => (shot.id === 'p2' ? { ...shot, hint: undefined } : shot)) });

/** On the building block of the parcel. */
const NOTE = 'Colour the parcel green.';
const PARCEL = (KEY_FRAMES_FIXTURES.parcel.answer.elements as Fields[]).filter(({ id }) => id === 'parcel');
/** The changes that carry out the note. */
const UPDATE_ANSWER = JSON.stringify({ elements: PARCEL.map((element) => ({ ...element, tone: 'positive' })), notApplied: [] });

const KEY_FRAMES = { mode: 'key-frames' };
const UPDATE = { mode: 'update' };
const MODEL = 'Stored answer';
/** No run of the trial has this id: nobody asks a model here. */
const SOME_RUN = 'run-000000000000';
const MOST_PARTS = 20;

/** The answer of a tool as an object. Throws with its words when the tool refuses. */
async function done(tools: ToolCaller, name: string, args: Fields): Promise<Fields> {
  const { isError, text } = await tools.call(name, args);
  if (isError) throw new Error(`${name}: ${text}`);
  return JSON.parse(text) as Fields;
}

/** Reads the request to its last part, as an app is told to, and says how many there were. */
async function readRequest(tools: ToolCaller, fields: Fields): Promise<number> {
  for (let part = 1; part <= MOST_PARTS; part += 1) {
    const { isError, text } = await tools.call('get_own_model_request', { ...fields, part });
    if (isError) throw new Error(`get_own_model_request: ${text}`);
    if (text.endsWith('Now write the answer.')) return part;
  }
  throw new Error('The request has no end.');
}

/** What Ben gets for Ann's storyboard: one line, and which tools gave him something. */
async function askAsStranger(tools: ToolCaller, storyboardId: string, versionId: string, sceneId: string): Promise<AppFact> {
  const asks: [string, Fields][] = [
    ['get_storyboard', {}],
    ['get_version', { versionId }],
    ['get_generation', { runId: SOME_RUN }],
    ['get_own_model_request', KEY_FRAMES],
    ['submit_own_model_answer', { ...KEY_FRAMES, answer: GOOD_ANSWER, model: MODEL }],
    ['update_scene', { sceneId, title: 'Taken' }],
    ['add_notes', { versionId, notes: [{ scope: 'story', text: 'Taken' }] }],
    ['restore_version', { versionId }],
  ];
  const replies = await Promise.all(asks.map(async ([name, args]) => ({ name, ...(await tools.call(name, { storyboardId, ...args })) })));
  const opened = replies.filter(({ isError }) => !isError).map(({ name }) => name);
  const reasons = [...new Set(replies.map(({ text }) => text))];
  const listed = (await tools.call('list_storyboards')).text.includes(storyboardId);
  return {
    ok: opened.length === 0 && !listed,
    seen: `Ben, with the id: ${opened.length === 0 ? `${asks.length} tools refuse (${reasons.join(' / ')})` : `OPENED by ${opened.join(', ')}`}; in his list: ${listed ? 'IT IS THERE' : 'not there'}`,
  };
}

/** Whether the endpoint refuses the token and the auth server its renewal. */
async function isOut({ serverUrl, ann }: WayCheck, app: WayApp, tokens: WayTokens): Promise<{ ok: boolean; seen: string }> {
  const { status, challenge } = await statusOfMcp(serverUrl, { authorization: `Bearer ${tokens.token}` });
  const renewal = await ann.renew(app, tokens).then(() => 'WENT THROUGH', (error: unknown) => (error instanceof Error ? error.message : 'refused'));
  const ok = status === 401 && challenge.includes('error="invalid_token"') && renewal !== 'WENT THROUGH';
  return { ok, seen: `the next call ${status}, the renewal: ${renewal}` };
}

/** Walks the whole way and tells each line as it is seen. A step that cannot be done throws. */
export async function checkWay(check: WayCheck, tell: (fact: AppFact) => void): Promise<void> {
  const { serverUrl, ann, ben } = check;
  const claude = await ann.connect('Claude Code');
  const codex = await ann.connect('Codex');
  const stranger = await ben.connect('Claude Code');
  const strangerCodex = await ben.connect('Codex');
  const asked = [claude, codex, stranger, strangerCodex].filter(({ wasAsked }) => wasAsked).length;
  tell({ ok: asked === 4, seen: `Ann and Ben logged in by code and let in Claude Code and Codex; asked first: ${asked} of 4` });

  const inClaude = await callTools(serverUrl, claude.token);
  const created = await done(inClaude, 'create_storyboard', { name: 'The way of a parcel', scenes: SCENES });
  const storyboardId = String(created.storyboardId);
  const sceneIds = (created.scenes as { id: string }[]).map(({ id }) => id);
  tell({ ok: sceneIds.length === SCENES.length, seen: `Claude Code made a storyboard with ${sceneIds.length} scenes` });

  const inCodex = await callTools(serverUrl, codex.token);
  const own = { storyboardId, ...KEY_FRAMES, model: MODEL };
  const parts = await readRequest(inCodex, { storyboardId, ...KEY_FRAMES });
  const faulty = await done(inCodex, 'submit_own_model_answer', { ...own, answer: FAULTY_ANSWER });
  tell({ ok: faulty.state === 'correct it', seen: `Codex read the request in ${parts} parts; the answer with a fault: ${String(faulty.state)}, ${String(faulty.faults)} fault` });

  const renewed = await ann.renew('Codex', codex);
  const inRenewed = await callTools(serverUrl, renewed.token);
  const kept = await done(inRenewed, 'submit_own_model_answer', { ...own, answer: GOOD_ANSWER });
  const versionId = String(kept.versionId);
  tell({
    ok: renewed.token !== codex.token && kept.state === 'done' && kept.answers === 2 && kept.faultsLeft === 0,
    seen: `renewed in between; the corrected answer goes on with the rounds: ${String(kept.state)}, ${versionId} after ${String(kept.answers)} answers, ${String(kept.faultsLeft)} faults`,
  });
  const again = await done(inRenewed, 'submit_own_model_answer', { ...own, answer: GOOD_ANSWER });
  tell({ ok: again.versionId === versionId, seen: `the same answer again: ${String(again.versionId)}, no second version` });

  const noted = await done(inClaude, 'add_notes', { storyboardId, versionId, notes: [{ scope: 'block', target: 'element:parcel', text: NOTE }] });
  await readRequest(inClaude, { storyboardId, ...UPDATE });
  const updated = await done(inClaude, 'submit_own_model_answer', { storyboardId, ...UPDATE, model: MODEL, answer: UPDATE_ANSWER });
  const { versions } = await done(inClaude, 'get_storyboard', { storyboardId });
  const total = (versions as { total: number }).total;
  tell({
    ok: (noted.added as string[]).length === 1 && updated.state === 'done' && total === 2,
    seen: `Claude Code wrote a note on ${versionId} and carried it out: ${String(updated.state)}, ${String(updated.versionId)}; ${total} versions`,
  });
  const run = await inClaude.call('get_generation', { storyboardId, runId: SOME_RUN });
  tell({ ok: run.isError, seen: `a run that nobody started: ${run.text}` });

  for (const [app, { token }] of [['Claude Code', stranger], ['Codex', strangerCodex]] as const) {
    const tools = await callTools(serverUrl, token);
    const fact = await askAsStranger(tools, storyboardId, versionId, sceneIds[0] ?? '');
    tell({ ...fact, seen: `${app}: ${fact.seen}` });
    await tools.close();
  }

  await Promise.all([inClaude.close(), inCodex.close(), inRenewed.close()]);
  await ann.disconnect('Claude Code');
  const claudeOut = await isOut(check, 'Claude Code', claude);
  const codexIn = await statusOfMcp(serverUrl, { authorization: `Bearer ${renewed.token}` });
  tell({ ok: claudeOut.ok && codexIn.status === 200, seen: `Claude Code disconnected: ${claudeOut.seen}; Codex goes on: ${codexIn.status}` });
  await ann.disconnect('Codex');
  const codexOut = await isOut(check, 'Codex', renewed);
  tell({ ok: codexOut.ok, seen: `Codex disconnected: ${codexOut.seen}` });
  const other = await statusOfMcp(serverUrl, { authorization: `Bearer ${stranger.token}` });
  tell({ ok: other.status === 200, seen: `Ben's Claude Code goes on: ${other.status}` });
}
