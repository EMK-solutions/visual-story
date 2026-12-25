// @vitest-environment jsdom
import { cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardDoc, StoryboardScene } from '@/lib/storyboard-doc';
import { StoryboardStudio } from '../StoryboardStudio';
import { DOC_ID, jsonResponse } from './fake-api';
import { HALL_SCENE, PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_SCENES, PARCEL_V1, asDraft } from './parcel-versions';
import { noteField, openFrame, openTab, openUpdate, startUpdate } from './review-page';
import { AGENT, GET, V2, app, withNotes } from './update-host';

/** A scene whose script changed after its key frames were made, in step 4. */

configure({ asyncUtilTimeout: 5_000 });

const [WAREHOUSE, ROAD] = PARCEL_SCENES as [StoryboardScene, StoryboardScene];
const VERSION_SCENES = PARCEL_SCENES.map(({ id, title, shows }, index) => ({ sceneId: id, title, shows, first: 2 * index + 1, last: 2 * index + 2, answerSceneId: ['warehouse', 'delivery'][index] ?? '' }));
const V1 = { ...PARCEL_V1, scenes: VERSION_SCENES };
const CHANGED: StoryboardScene = { ...ROAD, speech: `${ROAD.speech.split('\n')[0]}\nIt rains.` };

async function show(scenes: StoryboardScene[] = [WAREHOUSE, CHANGED], over: Partial<StoryboardDoc> = {}, routes: Parameters<typeof app>[1] = {}) {
  const api = app(withNotes({ scenes, versions: [V1], ...over }), {
    [`${GET}/versions/v1`]: () => jsonResponse({ version: V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }),
    ...routes,
  });
  render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 4 }));
  await screen.findByRole('navigation', { name: 'Frames' });
  return { api, user: userEvent.setup() };
}

const bar = () => screen.queryByRole('note');
const isSeen = () => bar() !== null && !bar()?.classList.contains('invisible');
const inBar = (name: string) => within(bar() as HTMLElement).getByRole('button', { name });
const topButton = () => screen.queryByRole('button', { name: /key frames$/ });
const ticks = () => screen.getAllByRole<HTMLInputElement>('checkbox', { name: /^Include scene / }).map((one) => one.checked);
const makeAgain = () => screen.queryByRole('button', { name: 'Make this scene again' });

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the bar of a changed scene', () => {
  it('is seen on the changed scene, keeps its room on another, and is not there enlarged', async () => {
    const { user } = await show();
    expect(bar()).not.toBeNull();
    expect(isSeen()).toBe(false);
    await openFrame(user, '2.1');
    expect(isSeen()).toBe(true);
    expect(bar()?.textContent).toContain('The script of this scene changed after these key frames were made.');
    await user.click(screen.getByRole('button', { name: 'Enlarge' }));
    expect(bar()).toBeNull();
  });

  it('leads from an animated draft to Create, which animates the scene again', async () => {
    const draft = asDraft(V1);
    const { user } = await show(undefined, { versions: [draft] }, { [`${GET}/versions/v1`]: () => jsonResponse({ version: draft, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }) });
    expect(topButton()?.textContent).toBe('1 scene needs key frames');
    await openFrame(user, '2.1');
    await user.click(inBar('Create again'));
    await screen.findByRole('button', { name: 'Animate 1 scene' });
    expect(ticks()).toEqual([false, true]);
  });

  it('takes no room in a version without a changed scene', async () => {
    const { user } = await show(PARCEL_SCENES);
    await openFrame(user, '2.1');
    expect(bar()).toBeNull();
    expect(topButton()).toBeNull();
  });

  it('stays while the story plays', async () => {
    const { user } = await show();
    await openFrame(user, '2.2');
    await user.click(screen.getByRole('button', { name: 'Play' }));
    await screen.findByRole('button', { name: 'Pause' });
    expect(isSeen()).toBe(true);
  });

  it('shows the change in the Script tab, with the focus on its heading', async () => {
    const { user } = await show();
    await openFrame(user, '2.1');
    await user.click(inBar('Show the change'));
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Script');
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'What changed in this scene' }));
    const lines = within(screen.getByRole('region', { name: 'Words' })).getAllByRole('listitem');
    expect(lines.map((line) => line.textContent)).toEqual([ROAD.speech.split('\n')[0], `Before ${ROAD.speech.split('\n')[1]}`, 'Now It rains.']);
    expect(lines.map((line) => line.querySelector('del, ins')?.tagName)).toEqual([undefined, 'DEL', 'INS']);
    expect(screen.queryByRole('region', { name: 'What the scene shows' })).toBeNull();
    await openFrame(user, '1.1');
    expect(screen.queryByRole('heading', { name: 'What changed in this scene' })).toBeNull();
  });

  it('leads to Create with only this scene ticked, and starts nothing', async () => {
    const { api, user } = await show([WAREHOUSE, CHANGED, HALL_SCENE]);
    await openFrame(user, '2.1');
    await user.click(inBar('Create again'));
    await screen.findByRole('button', { name: 'Create key frames for 1 scene' });
    expect(ticks()).toEqual([false, true, false]);
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Create' }));
    expect(api.calls.filter((call) => call.method !== 'GET')).toEqual([]);
  });
});

describe('a changed layout', () => {
  const BESIDE = { ...ROAD, staging: { kind: 'beside', side: 'left' } } satisfies StoryboardScene;

  it('has its mark in the band and its own bar, whose change is the layout alone', async () => {
    const { user } = await show([WAREHOUSE, BESIDE]);
    expect(within(screen.getByRole('navigation', { name: 'Frames' })).getAllByText('Layout changed')).toHaveLength(1);
    expect(isSeen()).toBe(false);
    await openFrame(user, '2.1');
    expect(bar()?.textContent).toContain('The layout of this scene changed after these key frames were made.');
    await user.click(inBar('Show the change'));
    const lines = within(screen.getByRole('region', { name: 'Layout' })).getAllByRole('listitem');
    expect(lines.map((line) => line.textContent)).toEqual(['Before Content only', 'Now Speaker left, animation 60%']);
    expect(screen.queryByRole('region', { name: 'Words' })).toBeNull();
    await user.click(inBar('Create again'));
    await screen.findByRole('button', { name: 'Create key frames for 1 scene' });
    expect(ticks()).toEqual([false, true]);
  });

  it('stands below the words when both changed', async () => {
    const { user } = await show([WAREHOUSE, { ...BESIDE, speech: CHANGED.speech }]);
    await openFrame(user, '2.1');
    expect(bar()?.textContent).toContain('The script of this scene changed');
    await user.click(inBar('Show the change'));
    const names = screen.getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent);
    expect(names).toEqual(['Words', 'Layout']);
  });
});

describe('another shape', () => {
  const tall = () => ({ settings: { ...withNotes().settings, format: { shape: '9:16' as const, staging: { kind: 'content' as const } } } });
  const SILENT: StoryboardScene = { id: 'scene-dddd4444', title: 'The end', shows: '', speech: '' };

  it('has one bar on every scene, with no change to show and no mark in the band', async () => {
    const { user } = await show([WAREHOUSE, CHANGED], tall());
    const words = 'The story is 9:16 now. These key frames are 16:9, so all scenes have to be made again.';
    for (const label of ['1.1', '2.1']) {
      await openFrame(user, label);
      expect(isSeen()).toBe(true);
      expect(bar()?.textContent).toBe(`${words}Create again`);
    }
    await openTab(user, 'Script');
    expect(screen.queryByRole('heading', { name: 'What changed in this scene' })).toBeNull();
    expect(screen.queryByText(/^(Shape|Layout|Script) changed$/)).toBeNull();
  });

  it('leads to Create with every scene that has words', async () => {
    const { api, user } = await show([WAREHOUSE, HALL_SCENE, ROAD, SILENT], tall());
    await user.click(inBar('Create again'));
    await screen.findByRole('button', { name: 'Create key frames for 3 scenes' });
    expect(ticks()).toEqual([true, true, true, false]);
    expect(api.calls.filter((call) => call.method !== 'GET')).toEqual([]);
  });
});

describe('Make this scene again', () => {
  it('leads to Create with only that scene ticked, also for a scene that did not change', async () => {
    const { api, user } = await show();
    await user.click(screen.getByRole('button', { name: 'Menu of scene 1' }));
    await user.click(within(screen.getByRole('group', { name: 'Scene 1' })).getByRole('button', { name: 'Make this scene again' }));
    await screen.findByRole('button', { name: 'Create key frames for 1 scene' });
    expect(ticks()).toEqual([true, false]);
    expect(api.calls.filter((call) => call.method !== 'GET')).toEqual([]);
  });

  it('is not there for a scene that is gone from the script, which has no bar either', async () => {
    const { user } = await show([CHANGED]);
    expect(isSeen()).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Menu of scene 1' }));
    expect(screen.getByRole('group', { name: 'Approvals of scene 1' })).toBeTruthy();
    expect(makeAgain()).toBeNull();
  });

  it('is not there for a scene without words', async () => {
    const { user } = await show([WAREHOUSE, { ...ROAD, speech: '' }]);
    await user.click(screen.getByRole('button', { name: 'Menu of scene 2' }));
    expect(makeAgain()).toBeNull();
  });
});

describe('the scenes that need key frames, in the top bar', () => {
  it('counts the new and the changed ones, and leads to Create with them ticked', async () => {
    const { user } = await show([WAREHOUSE, CHANGED, HALL_SCENE]);
    expect(topButton()?.textContent).toBe('2 scenes need key frames');
    await user.click(topButton() as HTMLElement);
    await screen.findByRole('button', { name: 'Create key frames for 2 scenes' });
    expect(ticks()).toEqual([false, true, true]);
  });

  it('says one scene in the singular, and is not there in Compare', async () => {
    const { user } = await show([WAREHOUSE, CHANGED], { versions: [V1, V2] });
    expect(topButton()?.textContent).toBe('1 scene needs key frames');
    await user.click(screen.getByRole('button', { name: 'Compare' }));
    expect(topButton()).toBeNull();
  });

  it('is not there during a run', async () => {
    const { user } = await show(undefined, {}, { [AGENT]: () => new Promise<Response>(() => undefined) });
    await startUpdate(user);
    await waitFor(() => expect(topButton()).toBeNull());
  });
});

it('leaves the notes, the approvals and Update storyboard of a changed scene as they are', async () => {
  const { user } = await show();
  await openFrame(user, '2.1');
  await user.type(noteField(), ' And rain.');
  expect(noteField().value).toMatch(/ And rain\.$/);
  await openFrame(user, '2.2');
  await openTab(user, 'Notes');
  await user.click(screen.getByRole('button', { name: 'Approve frame' }));
  expect(screen.getByText('✓ Approved. An update cannot change this frame.')).toBeTruthy();
  await openUpdate(user);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Start update' }).disabled).toBe(false);
});
