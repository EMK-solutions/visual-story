// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { StoryboardDoc, StoryboardScene } from '@/lib/storyboard-doc';
import { ESTIMATE, GET, POST, PUT, VERSION, answer, baseRoutes, button, clearPage, current, defer, estimateRoute, failedResponse, posts, scenesAnswer, show, stepButtons, stubPage } from './create-host';
import { DOC_ID, fakeApi, jsonResponse, savedIn } from './fake-api';
import { asDraft, HALL_SCENE, PARCEL_ANSWER, PARCEL_APPROVALS, PARCEL_NOTES, PARCEL_PROJECT, PARCEL_SCENES, SCENES_ANSWER, SCENES_PROJECT, parcelDoc, scenesVersion } from './parcel-versions';

/** *Create* after a first run: which scenes are ticked, what the run would do, and what is sent (AC-SB-003-8, 9, 10). */

const [WAREHOUSE, ROAD] = PARCEL_SCENES as [StoryboardScene, StoryboardScene];
const CHANGED: StoryboardScene = { ...ROAD, speech: `${ROAD.speech}\nAnd one more thing.` };
const SILENT: StoryboardScene = { id: 'scene-dddd4444', title: 'The end', shows: '', speech: '' };
/** An approved, a new, a changed and a silent scene. */
const grownDoc = (over: Partial<StoryboardDoc> = {}) => parcelDoc({ scenes: [WAREHOUSE, HALL_SCENE, CHANGED, SILENT], approvals: PARCEL_APPROVALS, notes: PARCEL_NOTES, ...over });

const box = (n: number) => screen.getByRole<HTMLInputElement>('checkbox', { name: `Include scene ${n}` });
const boxes = () => screen.getAllByRole<HTMLInputElement>('checkbox', { name: /^Include scene / });
const ticks = () => boxes().map((one) => one.checked);
const states = () => Array.from(screen.getByRole('list', { name: 'Scenes' }).children, (row) => Array.from(row.lastElementChild?.children ?? [], (line) => line.textContent));
const panel = () => within(screen.getByRole('region', { name: 'Key frames' }));
const enabled = (name: string) => waitFor(() => expect(button(name).disabled).toBe(false));

function open(doc: StoryboardDoc = grownDoc(), over: Parameters<typeof baseRoutes>[0] = {}) {
  let stored = doc;
  const api = fakeApi(
    baseRoutes({
      [GET]: () => jsonResponse({ doc: stored }),
      [PUT]: (init) => {
        stored = savedIn(stored, init);
        return jsonResponse({ doc: stored });
      },
      ...over,
    }),
  );
  show();
  return { api, user: userEvent.setup() };
}

beforeEach(stubPage);
afterEach(clearPage);

describe('on an animated draft', () => {
  const [v1] = grownDoc().versions;
  if (v1 === undefined) throw new Error('The grown storyboard has a version.');
  const draft = asDraft({ ...v1, id: 'v2', answerFile: 'v2.answer.json', projectFile: 'v2.project.json' });
  const draftRoute = { [VERSION.replace(/v1$/, 'v2')]: () => jsonResponse({ version: draft, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }) };
  const both = () => ({ ...grownDoc(), versions: [v1, draft], currentVersionId: 'v2' });

  it('ticks what is new or changed, says what stays, and animates it', async () => {
    const { api, user } = open(both(), { ...draftRoute, [POST]: () => defer().promise });
    await enabled('Animate 2 scenes');
    expect(ticks()).toEqual([false, true, true, false]);
    expect(panel().getByText('1 scene keeps its key frames, moves, notes and approvals.')).toBeTruthy();
    await user.click(button('Animate 2 scenes'));
    expect(await screen.findByRole('heading', { name: 'Animating 2 scenes' })).toBeTruthy();
    expect(posts(api).map(({ body }) => body)).toMatchObject([{ mode: 'animated', sceneIds: [HALL_SCENE.id, ROAD.id], basedOn: 'v2' }]);
  });

  it('offers key frames of the whole story under the other options', async () => {
    const { api, user } = open(both(), { ...draftRoute, [POST]: () => defer().promise });
    await enabled('Animate 2 scenes');
    await user.click(button('Other options'));
    expect(screen.queryByRole('button', { name: 'Create animated draft' })).toBeNull();
    await user.click(button('Create key frames only'));
    await waitFor(() => expect(posts(api).map(({ body }) => body)).toEqual([expect.objectContaining({ mode: 'key-frames' })]));
    expect(posts(api)[0]?.body).not.toHaveProperty('sceneIds');
  });
});

describe('the scenes to make', () => {
  it('ticks the new and the changed scene, and shows how each stands', async () => {
    open();
    await enabled('Create key frames for 2 scenes');
    expect(ticks()).toEqual([false, true, true, false]);
    expect(states()).toEqual([['All approved', '2 key frames'], ['No key frames yet'], ['Script changed', '2 key frames'], ['No words yet']]);
    expect(boxes().map((one) => one.disabled)).toEqual([false, false, false, true]);
    expect(panel().getByText('1 scene keeps its key frames, notes and approvals.')).toBeTruthy();
    expect(panel().getByText('The notes on scene 3 stay in version v1 and are not sent.')).toBeTruthy();
  });

  it('names a changed layout, and says what a kept scene keeps', async () => {
    const { user } = open(parcelDoc({ scenes: [WAREHOUSE, { ...ROAD, staging: { kind: 'beside', side: 'left' } }, HALL_SCENE] }));
    await enabled('Create key frames for 2 scenes');
    expect(states()).toEqual([['2 key frames'], ['Layout changed', '2 key frames'], ['No key frames yet']]);
    await user.click(box(2));
    expect(panel().getByText('Scene 2 keeps the layout it was made with.')).toBeTruthy();
  });

  it('has All, None, and New and changed for the default', async () => {
    const { user } = open();
    await enabled('Create key frames for 2 scenes');
    await user.click(button('All'));
    expect(ticks()).toEqual([true, true, true, false]);
    expect(panel().getByText('Scene 1 has approved key frames. They will be made again.')).toBeTruthy();
    expect(panel().getByText('This makes a whole new storyboard. Version v1 stays as it is.')).toBeTruthy();
    await user.click(button('None'));
    expect(ticks()).toEqual([false, false, false, false]);
    expect(button('Create key frames').disabled).toBe(true);
    expect(panel().getByText('Tick at least one scene.')).toBeTruthy();
    await user.click(button('New and changed'));
    expect(ticks()).toEqual([false, true, true, false]);
  });

  it('has only All and None before the first run, and neither with one scene', async () => {
    open(parcelDoc({ versions: [], currentVersionId: null }));
    await enabled('Create key frames for 2 scenes');
    expect(screen.queryByRole('button', { name: 'New and changed' })).toBeNull();
    expect(button('None')).toBeTruthy();
    clearPage();
    stubPage();
    open(parcelDoc({ scenes: [WAREHOUSE], versions: [], currentVersionId: null }));
    await enabled('Create key frames for 1 scene');
    expect(screen.queryByRole('button', { name: /^(All|None)$/ })).toBeNull();
  });

  it('says that nothing is left to make', async () => {
    open(parcelDoc());
    expect(await screen.findByText('Every scene has key frames that fit the script. Tick a scene to make it again.')).toBeTruthy();
    expect(button('Create key frames').disabled).toBe(true);
  });

  it('ticks nothing while the storyboard loads', async () => {
    const held = defer();
    open(grownDoc(), { [VERSION]: () => held.promise });
    await screen.findByRole('list', { name: 'Scenes' });
    expect(boxes().every((one) => one.disabled && !one.checked)).toBe(true);
    expect(button('Create key frames').disabled).toBe(true);
    expect(screen.queryByText('Tick at least one scene.')).toBeNull();
  });

  it('keeps the ticks over a visit to Script', async () => {
    const { user } = open();
    await enabled('Create key frames for 2 scenes');
    await user.click(box(1));
    await user.click(box(2));
    await user.click(stepButtons()[1] as HTMLElement);
    expect(current()).toBe(2);
    await user.click(stepButtons()[2] as HTMLElement);
    await waitFor(() => expect(ticks()).toEqual([true, false, true, false]));
  });
});

describe('the run of the ticked scenes', () => {
  it('sends the ticked scenes in the order of the script and the storyboard', async () => {
    const { api, user } = open(grownDoc(), { [POST]: () => jsonResponse(failedResponse()) });
    await enabled('Create key frames for 2 scenes');
    await user.click(box(2));
    await user.click(box(1));
    await user.click(box(2));
    await user.click(box(3));
    await enabled('Create key frames for 2 scenes');
    await user.click(button('Create key frames for 2 scenes'));
    await screen.findByRole('alert');
    expect(posts(api).map((call) => call.body)).toEqual([{ mode: 'key-frames', storyboardId: DOC_ID, editionId: 'e1', sceneIds: [WAREHOUSE.id, HALL_SCENE.id], basedOn: 'v1', stream: true }]);
  });

  it("shows the server's refusal above the button until the scene is ticked", async () => {
    const refusal = 'Scene 3 takes its board from scene 2. Tick it too.';
    const { user } = open(grownDoc(), {
      [ESTIMATE]: estimateRoute(answer, (url) => scenesAnswer(url.includes(CHANGED.id) ? {} : { problem: refusal, segments: 0, estimate: null })),
    });
    await enabled('Create key frames for 2 scenes');
    await user.click(box(3));
    const note = await screen.findByRole('note');
    expect(note.textContent).toBe(refusal);
    expect(note.compareDocumentPosition(button('Create key frames for 1 scene')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(button('Create key frames for 1 scene').disabled).toBe(true);
    await user.click(box(3));
    expect(screen.queryByRole('note')).toBeNull();
    await enabled('Create key frames for 2 scenes');
  });

  it('is not stopped by a problem of the whole story', async () => {
    const { user } = open(grownDoc(), { [ESTIMATE]: estimateRoute(() => answer({ problem: 'The story is too long.', segments: 0, estimates: null })) });
    await enabled('Create key frames for 2 scenes');
    await user.click(button('Other options'));
    expect(button('Create animated draft').disabled).toBe(true);
    expect(screen.getByRole('note').textContent).toBe('The story is too long.');
  });

  it('keeps the number of its start when the ticks change', async () => {
    const { user } = open(grownDoc(), { [POST]: () => defer().promise });
    await enabled('Create key frames for 2 scenes');
    await user.click(button('Create key frames for 2 scenes'));
    await screen.findByRole('heading', { name: 'Creating key frames for 2 scenes' });
    await user.click(box(1));
    expect(ticks()).toEqual([true, true, true, false]);
    expect(screen.getByRole('heading', { name: 'Creating key frames for 2 scenes' })).toBeTruthy();
  });

  it('goes back to the default ticks once a version is kept', async () => {
    const version = scenesVersion();
    const kept = grownDoc({ scenes: [WAREHOUSE, HALL_SCENE, ROAD], versions: [...parcelDoc().versions, version], currentVersionId: 'v2', updatedAt: '2026-12-02T12:00:00.000Z' });
    const { user } = open(grownDoc({ scenes: [WAREHOUSE, HALL_SCENE, ROAD] }), {
      [`${GET}/versions/v2`]: () => jsonResponse({ version, answer: SCENES_ANSWER, project: SCENES_PROJECT }),
      [POST]: () => jsonResponse({ ...failedResponse(), ok: true, done: true, basedOn: 'v1', project: PARCEL_PROJECT, projectAttempt: 1, saved: { doc: kept, version } }),
    });
    await enabled('Create key frames for 1 scene');
    await user.click(box(1));
    await enabled('Create key frames for 2 scenes');
    await user.click(button('Create key frames for 2 scenes'));
    await waitFor(() => expect(current()).toBe(4));
    await user.click(stepButtons()[2] as HTMLElement);
    await screen.findByText('Every scene has key frames that fit the script. Tick a scene to make it again.');
    expect(ticks()).toEqual([false, false, false]);
  }, 15_000);
});
