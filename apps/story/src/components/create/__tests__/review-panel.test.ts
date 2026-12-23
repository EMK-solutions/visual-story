// @vitest-environment jsdom
import { assembleKeyFrames, KEY_FRAMES_BLOCKS_FIXTURE, type Project } from '@visual-flow/story-core';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardApproval, StoryboardNote } from '@/lib/storyboard-doc';
import { addNote, withNote } from '@/lib/storyboard-notes';
import { boardReview } from '../board-review';
import { noteGroups } from '../note-list';
import { ReviewPanel } from '../ReviewPanel';
import type { ReviewTab } from '../review-view';
import { sheetOfVersion, storyboardView, type FrameView, type StoryboardView } from '../storyboard-view';
import type { CreateRunState } from '../use-create-run';
import { useFrameParts } from '../use-frame-parts';
import { useOpenNote } from '../use-open-note';
import type { ReviewPlayStatus } from '../use-review-playback';
import { useSelection } from '../use-selection';
import { NOTED_NOW as NOW, useNoteState } from './note-state';
import { applyTo, noteField } from './review-page';
import { PARCEL_ANSWER, PARCEL_PROJECT } from './parcel-versions';

const PARCEL = PARCEL_PROJECT as Project;
const PARCEL_SHEET = sheetOfVersion(PARCEL, PARCEL_ANSWER);
const PARCEL_VIEW = storyboardView(PARCEL, PARCEL_SHEET);
const BLOCKS = assembleKeyFrames(KEY_FRAMES_BLOCKS_FIXTURE.answer, KEY_FRAMES_BLOCKS_FIXTURE.segments, 'steps').project as Project;
const BLOCKS_VIEW = storyboardView(BLOCKS, sheetOfVersion(BLOCKS, JSON.stringify(KEY_FRAMES_BLOCKS_FIXTURE.answer)));

const held: { notes: StoryboardNote[]; approvals: StoryboardApproval[] } = { notes: [], approvals: [] };
const onOpen = vi.fn();
const onPlayMove = vi.fn();

interface HostProps {
  project?: Project;
  view?: StoryboardView;
  frameId?: string;
  /** Changes the frame shown before it reaches the panel. */
  change?: Partial<FrameView>;
  status?: ReviewPlayStatus;
  tab?: ReviewTab;
  runState?: CreateRunState;
  initialNotes?: StoryboardNote[];
  withReview?: boolean;
}

function Host({ project = PARCEL, view = PARCEL_VIEW, frameId = 'p2', change, status = 'still', tab: first = 'notes', runState, initialNotes, withReview = true }: HostProps) {
  const actions = useNoteState({ notes: initialNotes, runState });
  held.notes = [...actions.notes];
  held.approvals = [...actions.approvals];
  const [tab, setTab] = useState<ReviewTab>(first);
  const scene = view.scenes.find((one) => one.frames.some((frame) => frame.snapshotId === frameId));
  const frame = scene?.frames.find((one) => one.snapshotId === frameId);
  const review = withReview ? boardReview(actions, 'v1') : undefined;
  const partsOf = useFrameParts(project, PARCEL_SHEET);
  const selection = useSelection({ place: { frameId, sceneId: scene?.sceneId ?? '' }, parts: partsOf(frameId), isStill: status === 'still', openFrame: onOpen, onSelect: () => setTab('notes') });
  const note = useOpenNote(selection, review, view, partsOf);
  if (!scene || !frame) return null;
  const groups = review ? noteGroups(review.notes, 'v1', scene, frame, view, partsOf) : [];
  return createElement(ReviewPanel, { project, view, scene, frame: { ...frame, ...change }, review, selection, note, groups, onLeave: () => {}, hasEditor: true, change: null, status, tab, onTab: setTab, onOpen, onPlayMove, update: null });
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const show = (props: HostProps = {}) => {
  const view = render(createElement(Host, props));
  return { user: userEvent.setup(), rerender: (next: HostProps) => view.rerender(createElement(Host, next)) };
};
const tabOf = (name: string) => screen.getByRole('tab', { name });
const box = (name: string) => screen.getByRole('textbox', { name }) as HTMLTextAreaElement;
const approve = () => screen.getByRole('button', { name: 'Approve frame' }) as HTMLButtonElement;
const takeBack = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Take back approval' });
const panel = () => screen.getByRole('tabpanel');

describe('tabs', () => {
  it('shows four tabs, one selected and in the Tab order, which labels the panel', async () => {
    const { user } = show();
    expect(screen.getByRole('tablist', { name: 'Review' })).toBeDefined();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Notes', 'Script', 'Motion', 'Blocks']);
    await user.click(tabOf('Script'));
    expect(screen.getAllByRole('tab').map((tab) => tab.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false', 'false']);
    expect(screen.getAllByRole('tab').map((tab) => tab.tabIndex)).toEqual([-1, 0, -1, -1]);
    expect(panel().getAttribute('aria-labelledby')).toBe(tabOf('Script').id);
    expect(tabOf('Script').getAttribute('aria-controls')).toBe(panel().id);
  });

  it('chooses and focuses a tab with the arrows, Home and End, and marks the key as handled', () => {
    show();
    const press = (key: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key });
    tabOf('Notes').focus();
    for (const [key, name] of [['ArrowRight', 'Script'], ['End', 'Blocks'], ['ArrowRight', 'Notes'], ['ArrowLeft', 'Blocks'], ['Home', 'Notes']]) {
      expect(press(key ?? '')).toBe(false);
      expect(tabOf(name ?? '').getAttribute('aria-selected')).toBe('true');
      expect(document.activeElement).toBe(tabOf(name ?? ''));
    }
    expect(press('a')).toBe(true);
  });

  it('keeps the tab when the frame changes', () => {
    const { rerender } = show({ tab: 'script' });
    rerender({ tab: 'script', frameId: 'p3' });
    expect(tabOf('Script').getAttribute('aria-selected')).toBe('true');
  });
});

describe('notes', () => {
  it('writes and clears a note for the frame, the scene and the story', async () => {
    const { user } = show();
    const places = [
      ['This frame', { scope: 'frame', target: 'p2' }],
      ['This scene', { scope: 'scene', target: PARCEL_VIEW.scenes[0]?.sceneId }],
      ['Whole story', { scope: 'story' }],
    ] as const;
    for (const [reach, place] of places) {
      await applyTo(user, reach);
      await user.type(noteField(), 'Bigger');
      expect(held.notes).toEqual([expect.objectContaining({ ...place, versionId: 'v1', text: 'Bigger' })]);
      await user.clear(noteField());
      expect(held.notes).toEqual([]);
    }
  });

  it('disables Approve frame while the frame has a note, and says why', async () => {
    const { user } = show();
    await user.type(box('Note on frame 1.2'), 'Bigger');
    expect(approve().disabled).toBe(true);
    expect(screen.getByText('Remove the note to approve this frame.')).toBeDefined();
    await user.clear(box('Note on frame 1.2'));
    expect(approve().disabled).toBe(false);
    expect(screen.queryByText('Remove the note to approve this frame.')).toBeNull();
  });

  it('has the approval in place of the box of an approved frame, until it is taken back', async () => {
    const { user } = show();
    await user.click(approve());
    expect(screen.getByText('✓ Approved. An update cannot change this frame.')).toBeDefined();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(held.approvals).toEqual([{ versionId: 'v1', frameId: 'p2', at: NOW.toISOString() }]);
    expect(screen.queryByRole('button', { name: 'Approve frame' })).toBeNull();
    await user.click(takeBack());
    expect(box('Note on frame 1.2').disabled).toBe(false);
    expect(held.approvals).toEqual([]);
  });

  it('counts the notes that keep a frame from being approved, not those with a wider reach', () => {
    const on = { frameId: 'p2' };
    const one = addNote([], { id: 'n-1', versionId: 'v1', reach: { scope: 'frame', target: 'p2' }, on, text: 'Green' }, NOW);
    const two = addNote(one, { id: 'n-2', versionId: 'v1', reach: { scope: 'frame', target: 'p2' }, on, text: 'Large' }, NOW);
    show({ initialNotes: addNote(two, { id: 'n-3', versionId: 'v1', reach: { scope: 'story' }, on, text: 'Calm' }, NOW) });
    expect(screen.getByText('Remove the 2 notes to approve this frame.')).toBeDefined();
    cleanup();
    show({ initialNotes: addNote([], { id: 'n-3', versionId: 'v1', reach: { scope: 'story' }, on, text: 'Calm' }, NOW) });
    expect(approve().disabled).toBe(false);
  });

  it('disables Approve frame for a note written on a part of the frame', () => {
    const notes = addNote([], { id: 'n-part', versionId: 'v1', reach: { scope: 'frame', target: 'p2' }, on: { frameId: 'p2' }, text: 'Green' }, NOW);
    show({ initialNotes: notes });
    expect(approve().disabled).toBe(true);
  });

  it('shows another frame its own text', () => {
    const notes = withNote([], 'v1', { scope: 'frame', target: 'p2' }, 'Bigger', NOW);
    const { rerender } = show({ initialNotes: notes });
    expect(box('Note on frame 1.2').value).toBe('Bigger');
    rerender({ frameId: 'p3' });
    expect(box('Note on frame 2.1').value).toBe('');
  });

  it('disables every field and button while a run asks', () => {
    show({ runState: { kind: 'asking', mode: 'key-frames', startedAt: 0, answers: [] } });
    expect(screen.getAllByRole('textbox').map((one) => (one as HTMLTextAreaElement).disabled)).toEqual([true]);
    expect(approve().disabled).toBe(true);
  });

  it.each(['playing', 'moving'] as const)('has no field while %s, only the line', (status) => {
    show({ status });
    expect(screen.getByText('Pause to read and write notes.')).toBeDefined();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Approve frame' })).toBeNull();
  });

  it('says notes are off without a review', () => {
    show({ withReview: false });
    expect(screen.getByText('Notes are off in this view.')).toBeDefined();
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});

describe('script', () => {
  const headings = () => screen.getAllByRole('heading').map((heading) => heading.textContent);
  const words = (name: string) => within(screen.getByRole('region', { name })).getAllByRole('listitem').map((item) => item.textContent);
  const wordsOf = (frameId: string) =>
    PARCEL_VIEW.scenes.flatMap((scene) => scene.frames).find((frame) => frame.snapshotId === frameId)?.segments.map((segment) => `s${segment.number} ${segment.text}`);

  it('shows the words before, on and after the frame', () => {
    show({ tab: 'script' });
    expect(headings()).toEqual(['Before', 'On this frame', 'After']);
    expect(words('Before')).toEqual(wordsOf('p1'));
    expect(words('On this frame')).toEqual(wordsOf('p2'));
    expect(words('After')).toEqual(wordsOf('p3'));
  });

  it('leaves out the part without a frame at the first and the last frame', () => {
    const { rerender } = show({ tab: 'script', frameId: 'p1' });
    expect(headings()).toEqual(['On this frame', 'After']);
    rerender({ tab: 'script', frameId: 'p4' });
    expect(headings()).toEqual(['Before', 'On this frame']);
  });

  it('says a frame has no words', () => {
    show({ tab: 'script', change: { segments: [] } });
    expect(within(screen.getByRole('region', { name: 'On this frame' })).getByText('No words on this frame.')).toBeDefined();
  });
});

describe('motion', () => {
  const HINT = { moves: ['move', 'count'], text: 'The parcel leaves.', keeps: [] } as unknown as FrameView['hint'];

  it('says the first frame starts the story, without a button', () => {
    show({ tab: 'motion', frameId: 'p1' });
    expect(screen.getByText('Start of the story')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Play this move' })).toBeNull();
  });

  it('shows the hint with what stays, and plays the move', async () => {
    const { user } = show({ tab: 'motion', change: { hint: HINT, keeps: ['title', 'The warehouse'] } });
    expect(panel().textContent).toContain('move + count · The parcel leaves.');
    expect(screen.getByText('Stays: title, The warehouse')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Play this move' }));
    expect(onPlayMove).toHaveBeenCalledTimes(1);
  });

  it('says there is no hint that reads', () => {
    show({ tab: 'motion', change: { hint: null, keeps: [] } });
    expect(screen.getByText('No hint that reads: the player uses a plain move.')).toBeDefined();
    expect(panel().textContent).not.toContain('Stays:');
  });
});

describe('blocks', () => {
  const blocks: HostProps = { project: BLOCKS, view: BLOCKS_VIEW, tab: 'blocks', frameId: 'k2' };
  const names = () => [...panel().querySelectorAll('li > p:first-of-type')].map((one) => one.textContent);
  const inFrame = (id: string) => BLOCKS_VIEW.blocks.filter((item) => item.block.frames.includes(id)).map((item) => item.block.name);

  it('lists only the blocks of the frame, and all of them on Show all', async () => {
    const { user } = show(blocks);
    expect(inFrame('k2').length).toBeLessThan(BLOCKS_VIEW.blocks.length);
    expect(names()).toEqual(inFrame('k2'));
    const all = screen.getByRole('button', { name: 'Show all' });
    expect(all.getAttribute('aria-pressed')).toBe('false');
    await user.click(all);
    expect(all.getAttribute('aria-pressed')).toBe('true');
    expect(names()).toEqual(BLOCKS_VIEW.blocks.map((item) => item.block.name));
  });

  it('says there is no block in the frame', () => {
    show({ ...blocks, view: { ...BLOCKS_VIEW, blocks: [] } });
    expect(screen.getByText('No building blocks in this frame.')).toBeDefined();
  });

  it('opens a frame from a link of a block', async () => {
    const { user } = show(blocks);
    await user.click(within(panel()).getAllByRole('button', { name: '1.1' })[0] as HTMLElement);
    expect(onOpen).toHaveBeenCalledWith('k1');
  });

  it('has note buttons on a still frame and none while the story plays', () => {
    const { rerender } = show(blocks);
    expect(screen.getAllByRole('button', { name: 'Note' }).length).toBeGreaterThan(0);
    rerender({ ...blocks, status: 'playing' });
    expect(screen.queryByRole('button', { name: 'Note' })).toBeNull();
  });
});
