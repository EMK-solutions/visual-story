// @vitest-environment jsdom
import type { Project } from '@visual-flow/story-core';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Stage } from '../../Stage';
import type { StoryFormat } from '@/lib/story-format';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { ANIMATED, answer, baseRoutes, button, clearPage, CREATE, create, current, ESTIMATE, estimateRoute, failedResponse, GET, POST, posts, PUT, readyDoc, SCENES, scenesAnswer, show, stepButtons, stubPage, VERSION, waitForCreate } from './create-host';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_V1, asDraft, parcelDoc } from './parcel-versions';
import { tickAll } from './review-page';

type FakeApi = ReturnType<typeof fakeApi>;

beforeEach(stubPage);
afterEach(clearPage);

describe('step 3: the scenes', () => {
  const listed = () => Array.from(screen.getByRole('list', { name: 'Scenes' }).children as HTMLCollectionOf<HTMLElement>);
  const rows = async () => (await screen.findByRole('list', { name: 'Scenes' })) && listed();
  const versionCalls = (api: FakeApi) => api.calls.filter((call) => call.path.includes('/versions/'));
  const stills = (row: HTMLElement | undefined) => row?.querySelectorAll('.stage-frame').length;

  it('says that no scene has key frames before the first version, and asks for none', async () => {
    const api = fakeApi(baseRoutes());
    show();
    const [first, second] = await rows();
    expect(screen.getByRole('heading', { name: 'Which scenes need key frames?' })).toBeTruthy();
    expect(first?.textContent).toBe('1 In the warehouseEvery order starts in our warehouse. Within an hour, a parcel leaves the shelf.No key frames yet');
    expect(second?.textContent).toContain('No key frames yet');
    expect(stills(first)).toBe(0);
    expect(versionCalls(api)).toHaveLength(0);
  });

  it('says No words yet for a scene without words', async () => {
    fakeApi(baseRoutes({ [GET]: () => jsonResponse({ doc: { ...readyDoc(), scenes: [{ id: 'scene-1', title: '', shows: '', speech: '' }] } }) }));
    show();
    const [row] = await rows();
    expect(row?.textContent).toBe('Scene 1No words yet');
    expect(within(row as HTMLElement).getByRole<HTMLInputElement>('checkbox', { name: 'Include scene 1' }).disabled).toBe(true);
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

  it('shows the animated draft that is the current version, not the storyboard before it', async () => {
    const draft = asDraft({ ...PARCEL_V1, id: 'v2', answerFile: 'v2.answer.json', projectFile: 'v2.project.json' });
    const api = fakeApi(baseRoutes({ [GET]: () => jsonResponse({ doc: parcelDoc({ versions: [PARCEL_V1, draft], currentVersionId: 'v2' }) }), [VERSION.replace(/v1$/, 'v2')]: () => jsonResponse({ version: draft, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }) }));
    show();
    await waitFor(() => expect(listed()[0]?.textContent).toContain('2 key frames'));
    expect(listed()[0]?.textContent).not.toContain('No key frames yet');
    expect(versionCalls(api).map((call) => call.path)).toEqual([VERSION.replace('GET ', '').replace(/v1$/, 'v2')]);
  });

  it('says why a version cannot be read and reads it again; a scene can be ticked meanwhile', async () => {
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
    expect(button('Create key frames').disabled).toBe(true);
    await user.click(screen.getByRole('checkbox', { name: 'Include scene 2' }));
    await waitFor(() => expect(button('Create key frames for 1 scene').disabled).toBe(false));
    expect(screen.queryByText(/whole new storyboard|keeps its key frames/)).toBeNull();
    isBroken = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Which scenes need key frames?' }));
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
    await user.click(await screen.findByRole('button', { name: 'Other options' }));
    await screen.findByText(status === 200 ? 'About 30 s, about $0.04' : 'No guide.');
    expect(button('Create key frames').disabled).toBe(true);
    expect(button(ANIMATED).disabled).toBe(true);
  });

  it('says that a run makes a whole new storyboard only when one exists', async () => {
    const line = 'This makes a whole new storyboard. Version v1 stays as it is.';
    fakeApi(baseRoutes());
    show();
    await waitForCreate();
    expect(screen.queryByText(line)).toBeNull();
    cleanup();
    fakeApi(baseRoutes({ [GET]: () => jsonResponse({ doc: parcelDoc() }) }));
    show();
    await tickAll(userEvent.setup());
    expect(await screen.findByText(line)).toBeTruthy();
  });

  it('ticks all scenes after a change of shape and says why; back in the old shape nothing is left of it', async () => {
    const WARNING = 'The story is 9:16 now, and the key frames of v1 are 16:9. Key frames cannot change their shape, so all scenes have to be made again.';
    const doc = parcelDoc();
    const tall: StoryFormat = { shape: '9:16', staging: { kind: 'stacked', speaker: 'bottom' } };
    fakeApi(baseRoutes({ [GET]: () => jsonResponse({ doc: { ...doc, settings: { ...doc.settings, format: tall } } }) }));
    const user = userEvent.setup();
    show();
    await waitForCreate();
    const panel = within(screen.getByRole('region', { name: 'Key frames' }));
    expect(screen.getAllByText('Shape changed')).toHaveLength(2);
    const warning = panel.getByText(WARNING);
    const line = panel.getByText('This makes a whole new storyboard. Version v1 stays as it is.');
    expect(warning.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(panel.getByText('9:16, speaker below')).toBeTruthy();
    await user.click(screen.getByRole('checkbox', { name: 'Include scene 2' }));
    expect(panel.getByText('Scene 2 is not ticked: it has no key frames in 9:16 until you make it.')).toBeTruthy();
    cleanup();
    fakeApi(baseRoutes({ [GET]: () => jsonResponse({ doc }) }));
    show();
    await screen.findByText('Every scene has key frames that fit the script. Tick a scene to make it again.');
    expect(screen.queryByText(/^(Shape|Layout|Script) changed$|9:16|^Format$/)).toBeNull();
  });

  it('shows the problem of the ticked scenes above the button, and that of the whole story with the animated draft', async () => {
    const whole = () => answer({ problem: 'The story is too long.', segments: 0, estimates: null });
    fakeApi(baseRoutes({ [ESTIMATE]: estimateRoute(whole, () => scenesAnswer({ problem: 'The scenes are too long.', segments: 0, estimate: null })) }));
    const user = userEvent.setup();
    show();
    const note = await screen.findByRole('note');
    expect(note.textContent).toBe('The scenes are too long.');
    expect(note.compareDocumentPosition(button(CREATE)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(button(CREATE).disabled).toBe(true);
    await user.click(button('Other options'));
    expect(button(ANIMATED).disabled).toBe(true);
    expect(screen.getAllByRole('note').map((one) => one.textContent)).toEqual(['The scenes are too long.', 'The story is too long.']);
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

  it('sends a typed change first and then the run, with exactly the mode, the id, the scenes and no base', async () => {
    const api = fakeApi(baseRoutes({ [PUT]: () => jsonResponse({ doc: { ...readyDoc(), name: 'Q3 reviewX' } }), [POST]: () => jsonResponse(failedResponse()) }));
    const user = userEvent.setup();
    show();
    await user.type(await screen.findByRole('textbox', { name: 'Storyboard name' }), 'X');
    await create(user);
    await screen.findByRole('alert');
    const relevant = api.calls.filter((call) => call.method === 'PUT' || call.method === 'POST');
    expect(relevant.map((call) => call.method)).toEqual(['PUT', 'POST']);
    expect((relevant[0]?.body as { name: string }).name).toBe('Q3 reviewX');
    expect(relevant[1]?.body).toEqual({ mode: 'key-frames', storyboardId: DOC_ID, editionId: 'e1', sceneIds: ['scene-1', 'scene-2'], basedOn: null, stream: true });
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
