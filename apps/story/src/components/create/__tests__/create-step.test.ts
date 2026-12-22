// @vitest-environment jsdom
import { KEY_FRAMES_FIXTURES, assembleKeyFrames, type Project } from '@visual-flow/story-core';
import { act, cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardDoc, StoryboardMode } from '@/lib/storyboard-doc';
import type { EstimateAnswer, ModeEstimate } from '@/lib/storyboard-estimate';
import { Stage } from '../../Stage';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { StoryboardStudio } from '../StoryboardStudio';
import { DOC_ID, fakeApi, jsonResponse, openRun, storedDoc } from './fake-api';
import { PARCEL_ANSWER, PARCEL_NOTES, PARCEL_PROJECT, PARCEL_V1, parcelDoc } from './parcel-versions';
import { startUpdate } from './review-page';

type FakeApi = ReturnType<typeof fakeApi>;

// The autosave waits 800 ms before it saves.
configure({ asyncUtilTimeout: 5_000 });

const { parcel } = KEY_FRAMES_FIXTURES;
const SCENES = [
  { id: 'scene-1', title: 'In the warehouse', shows: 'Where an order starts.', speech: 'Every order starts in our warehouse. Within an hour, a parcel leaves the shelf.' },
  { id: 'scene-2', title: 'On the road', shows: 'The parcel travels.', speech: "It travels to the customer's door. Ninety-eight of a hundred arrive the next day." },
];
const GET = `GET /api/storyboards/${DOC_ID}`;
const PUT = `PUT /api/storyboards/${DOC_ID}`;
const ESTIMATE = `GET /api/storyboards/${DOC_ID}/estimate`;
const POST = 'POST /api/storyboard-agent';
const VERSION = `${GET}/versions/v1`;

const readyDoc = (): StoryboardDoc => storedDoc({ scenes: SCENES, versions: [], currentVersionId: null });
const keptDoc = (): StoryboardDoc => storedDoc({ scenes: SCENES });
const estimate = (mode: StoryboardMode): ModeEstimate => ({
  mode,
  model: { provider: 'openai', id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
  basis: 'measured',
  costUsd: { one: 0.0414, most: 0.1369 },
  seconds: { one: 29, most: 86 },
  basisNote: `From measured runs of GPT-6.2 Sol, for 4 segments (${mode}).`,
});
const answer = (over: Partial<EstimateAnswer> = {}): EstimateAnswer => ({
  problem: null,
  segments: 4,
  estimates: { 'key-frames': estimate('key-frames'), animated: estimate('animated') },
  ...over,
});
const project = (): unknown => JSON.parse(JSON.stringify(assembleKeyFrames(parcel.answer, parcel.segments, 'parcel').project));
const attempt = (faults: string[], seconds = 12) => ({ seconds, answerChars: 500, faults });
const savedResponse = (mode: StoryboardMode = 'key-frames') => ({
  ok: true,
  done: true,
  mode,
  attempts: [attempt(['a', 'b']), attempt([], 10)],
  project: project(),
  projectAttempt: 2,
  model: 'gpt-6.2-sol',
  costUsd: 0.04,
  seconds: 22,
  saved: { doc: keptDoc(), version: (keptDoc().versions[0] as NonNullable<StoryboardDoc['versions'][0]>) },
});
const failedResponse = () => ({ ...savedResponse(), ok: false, done: false, attempts: [attempt(['f1']), attempt(['f2']), attempt(['f3', 'f4', 'f5', 'f6'])], project: null, projectAttempt: null, saved: null });

const show = () => render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 3 }));
const CREATE = 'Create key frames for 2 scenes';
const ANIMATED = 'Create animated draft';
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const waitForCreate = async () => {
  const main = await screen.findByRole<HTMLButtonElement>('button', { name: CREATE });
  await waitFor(() => expect(main.disabled).toBe(false));
};
const create = async (user: ReturnType<typeof userEvent.setup>, name: typeof CREATE | typeof ANIMATED = CREATE) => {
  await waitForCreate();
  if (name === ANIMATED) await user.click(button('Other options'));
  await user.click(button(name));
};
const stepButtons = () => Array.from(screen.getByRole('navigation', { name: 'Steps' }).querySelectorAll('button'));
const current = () => stepButtons().findIndex((button) => button.getAttribute('aria-current') === 'step') + 1;
const defer = () => {
  let resolve: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((done) => (resolve = done));
  return { promise, resolve };
};
const baseRoutes = (over: Record<string, Parameters<typeof fakeApi>[0][string]> = {}) => ({
  [GET]: () => jsonResponse({ doc: readyDoc() }),
  [ESTIMATE]: () => jsonResponse(answer()),
  [VERSION]: () => jsonResponse({ version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }),
  ...over,
});
const posts = (api: FakeApi) => api.calls.filter((call) => call.method === 'POST');

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('step 3: the scenes', () => {
  const listed = () => Array.from(screen.getByRole('list', { name: 'Scenes' }).children as HTMLCollectionOf<HTMLElement>);
  const rows = async () => (await screen.findByRole('list', { name: 'Scenes' })) && listed();
  const versionCalls = (api: FakeApi) => api.calls.filter((call) => call.path.includes('/versions/'));
  const stills = (row: HTMLElement | undefined) => row?.querySelectorAll('.stage-frame').length;

  it('says that no scene has key frames before the first version, and asks for none', async () => {
    const api = fakeApi(baseRoutes());
    show();
    const [first, second] = await rows();
    expect(screen.getByRole('heading', { name: 'Every scene gets key frames' })).toBeTruthy();
    expect(first?.textContent).toBe('1 In the warehouseEvery order starts in our warehouse. Within an hour, a parcel leaves the shelf.No key frames yet');
    expect(second?.textContent).toContain('No key frames yet');
    expect(stills(first)).toBe(0);
    expect(versionCalls(api)).toHaveLength(0);
  });

  it('says No words yet for a scene without words', async () => {
    fakeApi(baseRoutes({ [GET]: () => jsonResponse({ doc: { ...readyDoc(), scenes: [{ id: 'scene-1', title: '', shows: '', speech: '' }] } }) }));
    show();
    expect((await rows())[0]?.textContent).toBe('Scene 1No words yet');
  });

  it('shows the first key frame and the number of key frames of each scene', async () => {
    fakeApi(baseRoutes({ [GET]: () => jsonResponse({ doc: parcelDoc() }) }));
    show();
    await waitFor(() => expect(listed().map((row) => row.textContent?.endsWith('2 key frames'))).toEqual([true, true]));
    await waitFor(() => expect(listed().map(stills)).toEqual([1, 1]));
    const parcelProject = PARCEL_PROJECT as Project;
    const drawnAt = (seconds: number | undefined) => render(createElement(Stage, { project: parcelProject, timeSeconds: seconds ?? -1, wholeText: true })).container.innerHTML;
    storyboardView(parcelProject, sheetOfVersion(parcelProject, PARCEL_ANSWER)).scenes.forEach((scene, index) => {
      const shown = listed()[index]?.querySelector('.storyboard-still')?.innerHTML;
      expect(shown).toBe(drawnAt(scene.frames[0]?.seconds));
      expect(shown).not.toBe(drawnAt(scene.frames[1]?.seconds));
    });
  });

  it('shows the storyboard before an animated draft that is the current version', async () => {
    const draft = { ...PARCEL_V1, id: 'v2', mode: 'animated' as const, answerFile: 'v2.answer.json', projectFile: 'v2.project.json' };
    const api = fakeApi(baseRoutes({ [GET]: () => jsonResponse({ doc: parcelDoc({ versions: [PARCEL_V1, draft], currentVersionId: 'v2' }) }) }));
    show();
    await waitFor(() => expect(listed()[0]?.textContent).toContain('2 key frames'));
    expect(versionCalls(api).map((call) => call.path)).toEqual([VERSION.replace('GET ', '')]);
  });

  it('says why a version cannot be read and reads it again; creating works meanwhile', async () => {
    let isBroken = true;
    fakeApi(
      baseRoutes({
        [GET]: () => jsonResponse({ doc: parcelDoc() }),
        [VERSION]: () => (isBroken ? jsonResponse({ error: 'The version could not be read.' }, 500) : jsonResponse({ version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT })),
      }),
    );
    const user = userEvent.setup();
    show();
    expect((await screen.findByRole('alert')).textContent).toBe('The version could not be read.');
    expect((await rows())[0]?.textContent).not.toMatch(/key frame|No words/);
    await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: CREATE }).disabled).toBe(false));
    isBroken = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Every scene gets key frames' }));
    await waitFor(() => expect(listed()[0]?.textContent).toContain('2 key frames'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('leads to the script without scenes', async () => {
    fakeApi(baseRoutes({ [GET]: () => jsonResponse({ doc: { ...readyDoc(), scenes: [] } }), 'GET /api/storyboard-examples': () => jsonResponse({ examples: [] }) }));
    const user = userEvent.setup();
    show();
    expect(await screen.findByText('No scenes yet.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Go to Script' }));
    expect(current()).toBe(2);
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Script' }));
  });
});

describe('step 3: the create actions', () => {
  it('shows one action with its estimate; step 3 is current and step 4 is disabled', async () => {
    fakeApi(baseRoutes());
    show();
    await waitForCreate();
    const panel = within(screen.getByRole('region', { name: 'Key frames' }));
    expect(panel.getByText('About 30 s, about $0.04')).toBeTruthy();
    const about = panel.getByText('About this estimate').closest('details');
    expect(about?.open).toBe(false);
    expect(Array.from(about?.querySelectorAll('p') ?? [], (line) => line.textContent)).toEqual([
      'Up to 85 s, $0.14 if the model must answer again.',
      'From measured runs of GPT-6.2 Sol, for 4 segments (key-frames).',
    ]);
    expect(panel.getByText('Business presentation, Balanced, Midnight, Inter')).toBeTruthy();
    expect(current()).toBe(3);
    expect(stepButtons()[3]?.disabled).toBe(true);
  });

  it('has the animated draft with its own estimate under Other options', async () => {
    fakeApi(baseRoutes());
    const user = userEvent.setup();
    show();
    await waitForCreate();
    expect(screen.queryByRole('button', { name: ANIMATED })).toBeNull();
    expect(button('Other options').getAttribute('aria-expanded')).toBe('false');
    await user.click(button('Other options'));
    expect(button('Other options').getAttribute('aria-expanded')).toBe('true');
    expect(button(ANIMATED).disabled).toBe(false);
    expect(screen.getByText('Every picture and every move of the whole story in one go.')).toBeTruthy();
    expect(screen.getByText('From measured runs of GPT-6.2 Sol, for 4 segments (animated).')).toBeTruthy();
  });

  it('counts one scene as one', async () => {
    fakeApi(baseRoutes({ [GET]: () => jsonResponse({ doc: { ...readyDoc(), scenes: SCENES.slice(0, 1) } }) }));
    show();
    expect(await screen.findByRole('button', { name: 'Create key frames for 1 scene' })).toBeTruthy();
  });

  it.each([200, 500])('has no number and cannot start without scenes (estimate %i)', async (status) => {
    fakeApi(baseRoutes({ [GET]: () => jsonResponse({ doc: { ...readyDoc(), scenes: [] } }), [ESTIMATE]: () => (status === 200 ? jsonResponse(answer()) : jsonResponse({ error: 'No guide.' }, 500)) }));
    const user = userEvent.setup();
    show();
    await screen.findByText(status === 200 ? 'About 30 s, about $0.04' : 'No guide.');
    expect(button('Create key frames').disabled).toBe(true);
    await user.click(button('Other options'));
    expect(button(ANIMATED).disabled).toBe(true);
  });

  it('says that a run makes a new version only when a storyboard exists', async () => {
    const line = 'This makes a new version of the whole story. The version you have stays.';
    fakeApi(baseRoutes());
    show();
    await waitForCreate();
    expect(screen.queryByText(line)).toBeNull();
    cleanup();
    fakeApi(baseRoutes({ [GET]: () => jsonResponse({ doc: parcelDoc() }) }));
    show();
    expect(await screen.findByText(line)).toBeTruthy();
  });

  it('shows a plan problem as a note, disables both buttons and goes back to step 2', async () => {
    fakeApi(baseRoutes({ [ESTIMATE]: () => jsonResponse(answer({ problem: 'The storyboard has no words yet.', segments: 0, estimates: null })) }));
    const user = userEvent.setup();
    show();
    expect((await screen.findByRole('note')).textContent).toBe('The storyboard has no words yet.');
    expect(button(CREATE).disabled).toBe(true);
    await user.click(button('Other options'));
    expect(button(ANIMATED).disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: /^2 Script/ }));
    expect(current()).toBe(2);
  });

  it("shows the route's message in the place of each estimate when it fails, and keeps the buttons usable", async () => {
    fakeApi(baseRoutes({ [ESTIMATE]: () => jsonResponse({ error: 'The guide could not be loaded.' }, 500) }));
    const user = userEvent.setup();
    show();
    expect(await screen.findAllByText('The guide could not be loaded.')).toHaveLength(1);
    expect(button(CREATE).disabled).toBe(false);
    await user.click(button('Other options'));
    expect(screen.getAllByText('The guide could not be loaded.')).toHaveLength(2);
    expect(button(ANIMATED).disabled).toBe(false);
  });

  it('sends a typed change first and then the run, with exactly the mode and the id', async () => {
    const api = fakeApi(baseRoutes({ [PUT]: () => jsonResponse({ doc: { ...readyDoc(), name: 'Q3 reviewX' } }), [POST]: () => jsonResponse(failedResponse()) }));
    const user = userEvent.setup();
    show();
    await user.type(await screen.findByRole('textbox', { name: 'Storyboard name' }), 'X');
    await create(user);
    await screen.findByRole('alert');
    const relevant = api.calls.filter((call) => call.method === 'PUT' || call.method === 'POST');
    expect(relevant.map((call) => call.method)).toEqual(['PUT', 'POST']);
    expect((relevant[0]?.body as { name: string }).name).toBe('Q3 reviewX');
    expect(relevant[1]?.body).toEqual({ mode: 'key-frames', storyboardId: DOC_ID, stream: true });
  });

  it('does not start while the last change is not saved', async () => {
    const api = fakeApi(baseRoutes({ [PUT]: () => jsonResponse({ error: 'The storyboard could not be saved.' }, 500) }));
    const user = userEvent.setup();
    show();
    await user.type(await screen.findByRole('textbox', { name: 'Storyboard name' }), 'X');
    await create(user);
    expect((await screen.findByRole('alert')).textContent).toMatch(/^Your last changes are not saved, so nothing was made\./);
    expect(posts(api)).toHaveLength(0);
  });
});

describe('step 3: the run', () => {
  it('counts the wait beside its estimate, with no create button on the page', async () => {
    const held = defer();
    fakeApi(baseRoutes({ [POST]: () => held.promise }));
    const user = userEvent.setup();
    show();
    await create(user);
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const progress = await screen.findByRole('group', { name: 'Progress' });
    await waitFor(() => expect(progress.textContent).toMatch(/^Writing the storyboard0:0\d \(about 0:30\)$/));
    act(() => void vi.advanceTimersByTime(23_000));
    await waitFor(() => expect(progress.textContent).toMatch(/^Writing the storyboard0:2\d \(about 0:30\)$/));
    expect(progress.textContent).not.toContain('Scene');
    expect(screen.queryByRole('button', { name: /^Create |^Other options/ })).toBeNull();
    vi.useRealTimers();
    held.resolve(jsonResponse(savedResponse()));
    await waitFor(() => expect(current()).toBe(4));
  });

  it('shows each finished answer of a run in lines, then opens step 4', async () => {
    const run = openRun();
    fakeApi(baseRoutes({ [POST]: () => run.response }));
    const user = userEvent.setup();
    show();
    await create(user);
    const progress = await screen.findByRole('group', { name: 'Progress' });
    act(() => {
      run.send({ type: 'start' });
      run.send({ type: 'answer', number: 1, most: 3, faults: 2 });
    });
    const steps = await within(progress).findByRole('list', { name: 'Finished steps' });
    expect(steps.textContent).toContain('Storyboard written');
    expect(within(progress).getByRole('status').textContent).toBe('Fixing 2 problems · pass 1 of 2');
    act(() => run.send({ type: 'answer', number: 2, most: 3, faults: 0 }));
    await waitFor(() => expect(steps.textContent).toContain('Problems fixed'));
    expect(within(progress).getByRole('status').textContent).toBe('Finishing');
    act(() => run.send({ type: 'result', result: savedResponse() }));
    await waitFor(() => expect(current()).toBe(4));
    expect(screen.getByText('Kept as version v1 · 22 s · $0.04')).toBeTruthy();
  });

  it('opens step 4 with the answers, the scenes and the kept version, and asks for estimates again', async () => {
    const replace = vi.spyOn(window.history, 'replaceState');
    const api = fakeApi(baseRoutes({ [POST]: () => jsonResponse(savedResponse()) }));
    const user = userEvent.setup();
    show();
    await create(user);
    await waitFor(() => expect(current()).toBe(4));
    expect(replace).toHaveBeenLastCalledWith(null, '', `/create?id=${DOC_ID}&step=4`);
    const progress = screen.getByRole('status', { name: 'Progress' });
    expect(within(progress).getByText('Answer 1: 2 faults, asked again (12 s)')).toBeTruthy();
    expect(within(progress).getByText('Answer 2: passes the checks (10 s)')).toBeTruthy();
    expect(within(progress).getByText('✓ Scene 1 · In the warehouse · 2 key frames')).toBeTruthy();
    expect(within(progress).getByText('Kept as version v1 · 22 s · $0.04')).toBeTruthy();
    expect(stepButtons()[3]?.textContent).toContain('Version 1 of 1 · Storyboard');
    await waitFor(() => expect(api.calls.filter((call) => call.path.endsWith('/estimate')).length).toBeGreaterThan(1));
  });

  it('opens step 4 after the animated draft is kept, posting the animated mode', async () => {
    const api = fakeApi(
      baseRoutes({
        [POST]: () => jsonResponse(savedResponse('animated')),
        [VERSION]: () => jsonResponse({ version: { ...(keptDoc().versions[0] as object), mode: 'animated' }, answer: JSON.stringify(parcel.answer), project: project() }),
      }),
    );
    const user = userEvent.setup();
    show();
    await create(user, ANIMATED);
    await waitFor(() => expect(current()).toBe(4));
    const draft = await screen.findByRole('region', { name: 'Animated draft' });
    expect(within(draft).getByRole('button', { name: 'Play' })).toBeTruthy();
    expect(posts(api)[0]?.body).toEqual({ mode: 'animated', storyboardId: DOC_ID, stream: true });
  });

  it('stays on step 3 with an alert when nothing passed the checks, and the buttons work again', async () => {
    fakeApi(baseRoutes({ [POST]: () => jsonResponse(failedResponse()) }));
    const user = userEvent.setup();
    show();
    await create(user);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('No answer passed the checks in 3 answers:\nf3\nf4\nf5');
    expect(screen.getByText('Answer 3: 4 faults (12 s)')).toBeTruthy();
    expect(current()).toBe(3);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: CREATE }).disabled).toBe(false);
  });

  it("shows the route's sentence for a full storyboard and for a model error", async () => {
    let status = 409;
    fakeApi(baseRoutes({ [POST]: () => (status === 409 ? jsonResponse({ error: 'This storyboard has the most versions it can keep.' }, 409) : jsonResponse({ error: 'The model did not answer.', kind: 'unavailable' }, 502)) }));
    const user = userEvent.setup();
    show();
    await create(user);
    expect((await screen.findByRole('alert')).textContent).toBe('This storyboard has the most versions it can keep.');
    status = 502;
    await create(user);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('The model did not answer.'));
  });

  it('keeps the author on step 2 when the answer arrives there, and shows the outcome back on step 3', async () => {
    const held = defer();
    fakeApi(baseRoutes({ [POST]: () => held.promise }));
    const user = userEvent.setup();
    show();
    await create(user);
    await user.click(await screen.findByRole('button', { name: /^2 Script/ }));
    expect(current()).toBe(2);
    held.resolve(jsonResponse(savedResponse()));
    await waitFor(() => expect(stepButtons()[3]?.disabled).toBe(false));
    expect(current()).toBe(2);
    expect(stepButtons()[3]?.textContent).toContain('Version 1 of 1 · Storyboard');
    await user.click(stepButtons()[2] as HTMLElement);
    expect(await screen.findByText('Kept as version v1 · 22 s · $0.04')).toBeTruthy();
  });
});

describe('step 3: the place of a run', () => {
  it('gives its title the focus and keeps the look', async () => {
    fakeApi(baseRoutes({ [POST]: () => defer().promise }));
    const user = userEvent.setup();
    show();
    await create(user);
    const title = await screen.findByRole('heading', { name: 'Creating the key frames' });
    expect(document.activeElement).toBe(title);
    expect(screen.getByText('You can go on with the script. This run uses the words as they were when it started.')).toBeTruthy();
    expect(screen.getByText('Business presentation, Balanced, Midnight, Inter')).toBeTruthy();
  });

  it('names an animated draft', async () => {
    fakeApi(baseRoutes({ [POST]: () => defer().promise }));
    const user = userEvent.setup();
    show();
    await create(user, ANIMATED);
    expect(await screen.findByRole('heading', { name: 'Creating the animated draft' })).toBeTruthy();
  });

  it('names an update started in Review, and takes no focus on the way in', async () => {
    const doc = parcelDoc({ notes: PARCEL_NOTES });
    fakeApi(baseRoutes({ [GET]: () => jsonResponse({ doc }), [PUT]: () => jsonResponse({ doc }), [POST]: () => defer().promise }));
    const user = userEvent.setup();
    render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 4 }));
    await screen.findByRole('tab', { name: 'Notes' });
    await startUpdate(user);
    await screen.findByText('Writing the changes');
    await user.click(stepButtons()[2] as HTMLElement);
    const title = await screen.findByRole('heading', { name: 'Updating the storyboard' });
    expect(document.activeElement).not.toBe(title);
  });

  it('puts a failure under the button and gives it the focus; Hide leaves the focus on the panel', async () => {
    fakeApi(baseRoutes({ [POST]: () => jsonResponse(failedResponse()) }));
    const user = userEvent.setup();
    show();
    await create(user);
    const alert = await screen.findByRole('alert');
    expect(document.activeElement).toBe(screen.getByRole('status', { name: 'Progress' }));
    expect(screen.getByText('The key frames were not created.')).toBeTruthy();
    expect(button('Other options').getAttribute('aria-expanded')).toBe('false');
    expect(button(CREATE).compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(button('Hide'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Key frames' }));
  });

  it('starts nothing on Enter after a failed animated draft, and keeps Other options open', async () => {
    const api = fakeApi(baseRoutes({ [POST]: () => jsonResponse({ ...failedResponse(), mode: 'animated' }) }));
    const user = userEvent.setup();
    show();
    await create(user, ANIMATED);
    await screen.findByRole('alert');
    expect(screen.getByText('The animated draft was not created.')).toBeTruthy();
    expect(button(ANIMATED).disabled).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole('status', { name: 'Progress' }));
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(posts(api)).toHaveLength(1);
  });

  it('keeps the estimate of its start after a change of step', async () => {
    let isStarted = false;
    const api = fakeApi(baseRoutes({ [ESTIMATE]: () => (isStarted ? jsonResponse({ error: 'No guide.' }, 500) : jsonResponse(answer())), [POST]: () => defer().promise }));
    const user = userEvent.setup();
    show();
    await create(user);
    isStarted = true;
    const estimates = () => api.calls.filter((call) => call.path.endsWith('/estimate')).length;
    const before = estimates();
    await user.click(stepButtons()[1] as HTMLElement);
    await user.click(stepButtons()[2] as HTMLElement);
    await waitFor(() => expect(estimates()).toBeGreaterThan(before));
    expect((await screen.findByRole('group', { name: 'Progress' })).textContent).toContain('(about 0:30)');
  });

  it('leaves the focus where the author went during the run', async () => {
    const held = defer();
    fakeApi(baseRoutes({ [POST]: () => held.promise }));
    const user = userEvent.setup();
    show();
    await create(user);
    const name = screen.getByRole('textbox', { name: 'Storyboard name' });
    await user.click(name);
    held.resolve(jsonResponse(failedResponse()));
    await screen.findByRole('alert');
    expect(document.activeElement).toBe(name);
  });
});

describe('step 3: the flush', () => {
  it('sends no run while the last change is still being saved', async () => {
    const held = defer();
    const api = fakeApi(baseRoutes({ [PUT]: () => held.promise, [POST]: () => jsonResponse(failedResponse()) }));
    const user = userEvent.setup();
    show();
    await user.type(await screen.findByRole('textbox', { name: 'Storyboard name' }), 'X');
    await create(user);
    await waitFor(() => expect(api.calls.some((call) => call.method === 'PUT')).toBe(true));
    await act(async () => {
      await new Promise((done) => setTimeout(done, 50));
    });
    expect(posts(api)).toHaveLength(0);
    held.resolve(jsonResponse({ doc: { ...readyDoc(), name: 'Q3 reviewX' } }));
    await waitFor(() => expect(posts(api)).toHaveLength(1));
  });
});
