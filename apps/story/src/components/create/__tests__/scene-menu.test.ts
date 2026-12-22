// @vitest-environment jsdom
import type { Project } from '@visual-flow/story-core';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardApproval, StoryboardNote } from '@/lib/storyboard-doc';
import { withNote } from '@/lib/storyboard-notes';
import { SceneMenu } from '../SceneMenu';
import { ReviewStep } from '../ReviewStep';
import type { BoardStates } from '../frame-states';
import { sheetOfVersion, storyboardView, type SceneView } from '../storyboard-view';
import type { CreateRunState } from '../use-create-run';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';
import { NOTED_NOW, useNoteState } from './note-state';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_V1 } from './parcel-versions';
import { openFrame, openTab } from './review-page';

const NOTED = withNote([], 'v1', { scope: 'frame', target: 'p2' }, 'Bigger parcel', NOTED_NOW);
const held: { approvals: StoryboardApproval[] } = { approvals: [] };

interface HarnessProps {
  notes?: StoryboardNote[];
  runState?: CreateRunState;
  isViewOnly?: boolean;
}

function Harness({ notes = NOTED, runState, isViewOnly }: HarnessProps) {
  const actions = useNoteState({ notes, runState });
  held.approvals = [...actions.approvals];
  return createElement(ReviewStep, {
    storyboardId: DOC_ID,
    versions: [PARCEL_V1],
    currentVersionId: 'v1',
    versionId: 'v1',
    onView: () => {},
    outcome: null,
    onHideOutcome: () => {},
    actions: isViewOnly ? undefined : actions,
    head: null,
  });
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  fakeApi({ [`GET /api/storyboards/${DOC_ID}/versions/v1`]: () => jsonResponse({ version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }) });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function show(props: HarnessProps = {}) {
  render(createElement(Harness, props));
  await screen.findByRole('navigation', { name: 'Frames' }, { timeout: 5_000 });
  return userEvent.setup();
}
const menuButton = (scene: number) => screen.getByRole<HTMLButtonElement>('button', { name: `Menu of scene ${scene}` });
const menu = (scene = 1) => screen.getByRole('group', { name: `Approvals of scene ${scene}` });
const approveAll = () => within(menu()).getByRole<HTMLButtonElement>('button', { name: 'Approve all frames' });
const takeBackAll = () => within(menu()).getByRole<HTMLButtonElement>('button', { name: 'Take back approvals' });
const line = () => within(menu()).getByRole('status').textContent;
const approvedIds = () => held.approvals.map(({ frameId }) => frameId);
const menus = () => screen.queryAllByRole('group', { name: /^Approvals of scene/ });

describe('the menu of a scene', () => {
  it('closes on Esc right after its button opened it, and leaves the selection', async () => {
    const user = await show();
    const scene = screen.getByRole('button', { name: /In the warehouse/ });
    await user.click(scene);
    await user.click(menuButton(1));
    expect(document.activeElement).toBe(menuButton(1));
    await user.keyboard('{Escape}');
    expect(menus()).toEqual([]);
    expect(document.activeElement).toBe(menuButton(1));
    expect(scene.getAttribute('aria-pressed')).toBe('true');
  });

  it('opens and closes by its button, one menu at a time', async () => {
    const user = await show();
    expect(menus()).toEqual([]);
    await user.click(menuButton(1));
    expect(menuButton(1).getAttribute('aria-expanded')).toBe('true');
    await user.click(menuButton(2));
    expect(menus()).toEqual([menu(2)]);
    expect(menuButton(1).getAttribute('aria-expanded')).toBe('false');
    await user.click(menuButton(2));
    expect(menus()).toEqual([]);
  });

  it('approves the frames without a note of their own and says which it leaves out', async () => {
    const user = await show();
    await user.click(menuButton(1));
    expect(line()).toBe('Approves frame 1.1. Leaves out 1.2: it has a note of its own.');
    expect(takeBackAll().disabled).toBe(true);
    await user.click(approveAll());
    expect(approvedIds()).toEqual(['p1']);
    expect(line()).toBe('1.2 is left out: it has a note of its own.');
    expect(approveAll().disabled).toBe(true);
    expect(document.activeElement).toBe(takeBackAll());
    await openFrame(user, '1.1');
    await openTab(user, 'Notes');
    expect(screen.getByText('✓ Approved. An update cannot change this frame.')).toBeTruthy();
  });

  it('takes back every approval of the scene, also one given singly in Notes', async () => {
    const user = await show({ notes: [] });
    await openFrame(user, '1.2');
    await user.click(screen.getByRole('button', { name: 'Approve frame' }));
    await user.click(menuButton(1));
    expect(line()).toBe('Approves frame 1.1.');
    await user.click(takeBackAll());
    expect(held.approvals).toEqual([]);
    expect(document.activeElement).toBe(approveAll());
  });

  it('closes on Esc alone: the selection stays and the focus is back on its button', async () => {
    const user = await show();
    await user.click(screen.getByRole('button', { name: /^The warehouse|^Warehouse/ }));
    const pressed = () => screen.queryAllByRole('button', { pressed: true }).filter((one) => one.closest('[role="group"][aria-label^="Parts of"]'));
    expect(pressed()).toHaveLength(1);
    await user.click(menuButton(1));
    await user.click(approveAll());
    await user.keyboard('{Escape}');
    expect(menus()).toEqual([]);
    expect(document.activeElement).toBe(menuButton(1));
    expect(pressed()).toHaveLength(1);
  });

  it('works on a folded scene and under All', async () => {
    const user = await show();
    await user.click(screen.getByRole('button', { name: 'Fold scene 2' }));
    await user.click(menuButton(2));
    await user.click(within(menu(2)).getByRole('button', { name: 'Approve all frames' }));
    expect(approvedIds()).toEqual(['p3', 'p4']);
    expect(screen.getByText('2 frames · 2 approved')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'All' }));
    await user.click(menuButton(1));
    await user.click(approveAll());
    expect(approvedIds()).toEqual(['p3', 'p4', 'p1']);
  });

  it('has both buttons off while a run asks', async () => {
    const user = await show({ runState: { kind: 'asking', mode: 'update', startedAt: 0, answers: [] } });
    await user.click(menuButton(1));
    expect(approveAll().disabled).toBe(true);
    expect(takeBackAll().disabled).toBe(true);
  });

  it('has *Make this scene again* as a third button, which never gets the focus passed on', async () => {
    const view = storyboardView(PARCEL_PROJECT as Project, sheetOfVersion(PARCEL_PROJECT as Project, PARCEL_ANSWER));
    const scene = view.scenes[0] as SceneView;
    const onMakeAgain = vi.fn();
    const onClose = vi.fn();
    function Host() {
      const [isApproved, setApproved] = useState(false);
      const states: BoardStates = { frames: new Map(scene.frames.map(({ snapshotId }) => [snapshotId, { isApproved, notes: 0 }])), sceneNotes: new Map() };
      return createElement(SceneMenu, { view, scene, states, isLocked: false, onApprove: (_id, approved) => setApproved(approved), onMakeAgain, onClose });
    }
    render(createElement(Host));
    const user = userEvent.setup();
    const group = screen.getByRole('group', { name: 'Scene 1' });
    expect(within(group).getAllByRole('button').map((one) => one.textContent)).toEqual(['Approve all frames', 'Take back approvals', 'Make this scene again']);
    await user.click(approveAll());
    expect(document.activeElement).toBe(takeBackAll());
    await user.click(takeBackAll());
    expect(document.activeElement).toBe(approveAll());
    const again = within(group).getByRole('button', { name: 'Make this scene again' });
    await user.click(again);
    expect(onMakeAgain).toHaveBeenCalledOnce();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('is not there without actions', async () => {
    await show({ isViewOnly: true });
    expect(screen.queryByRole('button', { name: /^Menu of scene/ })).toBeNull();
  });
});
