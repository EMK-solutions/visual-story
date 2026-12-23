import { createHash } from 'node:crypto';
import { KEY_FRAMES_FIXTURES, KEY_FRAMES_SCENES_FIXTURE, KEY_FRAMES_UPDATE_FIXTURE, readKeyFramesAnswer, type ChatMessage } from '@visual-flow/story-core';
import { newStoryboard, type NewVersion, type StoryboardDoc, type StoryboardMode, type StoryboardScene, type StoryboardVersion } from '@/lib/storyboard-doc';
import { addNote, withApproval } from '@/lib/storyboard-notes';
import type { Built } from '../agent-rounds';
import { checkStoryboardAnswer, newVersionOf, runFromDoc, runSettings, storyboardPrompt, type NewVersionArgs, type RunSettings, type StoryboardPrompt, type StoryboardRun } from '../storyboard-run';
import { checkScenesAnswer } from '../storyboard-scenes-check';
import { newScenesVersionOf, planScenes, scenesMessages } from '../storyboard-scenes-run';
import { checkUpdateAnswer, newUpdateVersionOf, planUpdate, updateMessages } from '../storyboard-update';

/**
 * What a 16:9 story without a speaker sends to a model and what its versions record (RS P3.0): the golden
 * `plain-requests.txt` holds this text, so a layout for a speaker can never change a plain story unseen.
 */

const NOW = new Date('2026-12-23T10:00:00.000Z');
const { parcel } = KEY_FRAMES_FIXTURES;
const PARCEL = JSON.stringify(parcel.answer);
const TEXTS = parcel.segments.map(({ text }) => text);
const NEW_TEXTS = KEY_FRAMES_SCENES_FIXTURE.segments.map(({ text }) => text);

const WAREHOUSE: StoryboardScene = { id: 'scene-aaaa1111', title: 'In the warehouse', shows: 'Where an order starts.', speech: `${TEXTS[0]} ${TEXTS[1]}` };
const HALL: StoryboardScene = { id: 'scene-cccc3333', title: 'At the sorting hall', shows: 'The parcel is sorted.', speech: `${NEW_TEXTS[2]} ${NEW_TEXTS[3]}` };
const ROAD: StoryboardScene = { id: 'scene-bbbb2222', title: 'On the road', shows: 'The parcel travels.', speech: `${TEXTS[2]} ${TEXTS[3]}` };

/** Git may check the guides out with CRLF: the text is compared as it is in the repository. */
const lf = (text: string): string => text.replace(/\r\n?/g, '\n');

interface Request {
  name: string;
  messages: ChatMessage[];
  /** The version the answer would be kept as. */
  version: NewVersion;
}

const docOf = (over: Partial<StoryboardDoc> = {}): StoryboardDoc => ({ ...newStoryboard('parcel-1a2b3c', 'Parcel', NOW), scenes: [WAREHOUSE, ROAD], ...over });

function settingsOf(doc: StoryboardDoc): RunSettings {
  const made = runSettings(doc);
  if (!made.ok) throw new Error(made.error);
  return made.settings;
}

/** The prompt with a fixed guide version: the real one is a hash of the bytes on this disk. */
const promptOf = async (run: StoryboardRun): Promise<StoryboardPrompt> => {
  const { system, user } = await storyboardPrompt(run);
  return { system: lf(system), user: lf(user), version: 'guide' };
};

const builtOf = <T>({ value, faults }: { value: T | null; faults: string[] }, answer: string): Built<T> => {
  if (value === null) throw new Error(`Nothing was built: ${faults.join(' ')}`);
  return { value, round: 1, answer };
};

const FIXED_RUN: Omit<NewVersionArgs, 'run' | 'prompt' | 'built'> = {
  attempts: [{ seconds: 5, answerChars: 10, faults: [] }],
  provider: 'openai',
  model: 'gpt-6.2-sol',
  isAgent: false,
  costUsd: 0.1,
  seconds: 5,
  at: NOW.toISOString(),
};

const storedAs = (id: string, { answer: _answer, project: _project, prompt: _prompt, ...version }: NewVersion): StoryboardVersion => ({
  ...version,
  id,
  createdAt: NOW.toISOString(),
  answerFile: `${id}.answer.json`,
  projectFile: `${id}.project.json`,
  promptFile: null,
});

async function createRequest(name: string, run: StoryboardRun, answer: string): Promise<Request> {
  const prompt = await promptOf(run);
  const messages: ChatMessage[] = [
    { role: 'system', content: prompt.system },
    { role: 'user', content: prompt.user },
  ];
  return { name, messages, version: newVersionOf({ ...FIXED_RUN, run, prompt, built: builtOf(checkStoryboardAnswer(run, answer), answer) }) };
}

function runOf(doc: StoryboardDoc, mode: StoryboardMode, sceneIds?: string[]): StoryboardRun {
  const made = runFromDoc(doc, mode, sceneIds);
  if (!made.ok) throw new Error(made.error);
  return made.run;
}

/** The first scene of the parcel story alone, as an answer. */
function warehouseOnly(): string {
  const { scenes, snapshots, keyVisuals, elements } = parcel.answer as Record<'scenes' | 'snapshots' | 'keyVisuals' | 'elements', Array<Record<string, unknown>>>;
  const shown = ['title', 'warehouse', 'parcel'];
  return JSON.stringify({
    ...parcel.answer,
    keyVisuals: keyVisuals.filter(({ id }) => id === 'warehouse'),
    elements: elements.filter(({ id }) => shown.includes(String(id))),
    snapshots: snapshots.slice(0, 2),
    scenes: scenes.slice(0, 1),
  });
}

const createRequests = async (): Promise<Request[]> => [
  await createRequest('storyboard of all scenes', runOf(docOf(), 'key-frames'), PARCEL),
  await createRequest('storyboard of one scene, one left out', runOf(docOf(), 'key-frames', [WAREHOUSE.id]), warehouseOnly()),
  // The same pictures as spec v3, with the moves code makes from the hints.
  await createRequest('animated draft', runOf(docOf(), 'animated'), JSON.stringify(readKeyFramesAnswer(parcel.answer).v3)),
];

/** v2 is an update of v1 that carried out one note; the new update has a note on a part, and p1 approved. */
async function updateRequest(first: NewVersion): Promise<Request> {
  const earlier = addNote([], { id: 'n-earlier', versionId: 'v1', reach: { scope: 'story' }, on: { frameId: 'p2' }, text: 'Calmer pictures' }, NOW);
  const v1 = storedAs('v1', first);
  const v2: StoryboardVersion = { ...storedAs('v2', first), mode: 'update', basedOn: 'v1', update: { notes: earlier, fixed: { frames: [], approved: [], keyVisuals: [] }, notApplied: [] } };
  const notes = addNote([], { id: 'n-part', versionId: 'v2', reach: { scope: 'frame', target: 'p3' }, on: { frameId: 'p3', part: { kind: 'element', id: 'house' } }, text: 'A truck instead' }, NOW);
  const doc = docOf({ versions: [v1, v2], currentVersionId: 'v2', notes, approvals: withApproval([], 'v2', 'p1', true, NOW) });
  const planned = planUpdate(doc, settingsOf(doc), 'v2', { version: v2, answer: PARCEL });
  if (!planned.ok) throw new Error(planned.error);
  const { plan } = planned;
  const prompt = await promptOf(plan.run);
  const answer = JSON.stringify({ ...KEY_FRAMES_UPDATE_FIXTURE.changes, notApplied: [] });
  const built = builtOf(checkUpdateAnswer(plan, answer), answer);
  return { name: 'update', messages: updateMessages(plan, prompt), version: newUpdateVersionOf({ ...FIXED_RUN, plan, prompt, built }) };
}

/** A new scene between the two kept ones, so the first key frame after it needs a new hint. */
async function scenesRequest(first: NewVersion): Promise<Request> {
  const v1 = storedAs('v1', first);
  const doc = docOf({ scenes: [WAREHOUSE, HALL, ROAD], versions: [v1], currentVersionId: 'v1' });
  const planned = planScenes(doc, settingsOf(doc), [HALL.id], 'v1', { version: v1, answer: PARCEL, project: null });
  if (!planned.ok || planned.kind !== 'scenes') throw new Error(planned.ok ? planned.kind : planned.error);
  const { plan } = planned;
  const prompt = await promptOf(plan.run);
  const answer = JSON.stringify(KEY_FRAMES_SCENES_FIXTURE.changes);
  const built = builtOf(checkScenesAnswer(plan, answer), answer);
  return { name: 'run of one scene, with a joint', messages: scenesMessages(plan, prompt), version: newScenesVersionOf({ ...FIXED_RUN, plan, prompt, built }) };
}

function requestText({ name, messages, version }: Request): string {
  const [system, ...turns] = messages.map(({ role, content }) => ({ role, content: lf(content) }));
  const digest = createHash('sha256').update(system?.content ?? '').digest('hex');
  return [
    `===== ${name} =====`,
    `--- system: ${system?.content.length} characters, sha256 ${digest} ---`,
    ...turns.flatMap(({ role, content }) => [`--- ${role} ---`, content]),
    '--- input ---',
    JSON.stringify(version.input, null, 2),
  ].join('\n');
}

/** Every request in turn, with the input record of its version. */
export async function plainRequestsText(): Promise<string> {
  const created = await createRequests();
  const [first] = created;
  if (first === undefined) throw new Error('No first storyboard.');
  const requests = [...created, await updateRequest(first.version), await scenesRequest(first.version)];
  return `${requests.map(requestText).join('\n\n')}\n`;
}
