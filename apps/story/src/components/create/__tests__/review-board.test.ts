// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement, useMemo, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FramePartRef, Project } from '@visual-flow/story-core';
import type { StoryboardApproval, StoryboardNote } from '@/lib/storyboard-doc';
import { addNote, withNote, writeNote } from '@/lib/storyboard-notes';
import type { LoadedBoard } from '../loaded-board';
import { ReviewBoard } from '../ReviewBoard';
import type { ReviewActions } from '../review-actions';
import { reviewStops } from '../review-time';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { TopBarMenu } from '../TopBarMenu';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_SCENES, updateVersion } from './parcel-versions';
import { areaRef, elementRef, partOf, STEPS_ANSWER, STEPS_PROJECT, STEPS_SHEET, stepsParts } from './steps-parts';

/** `wholeText` of every stage drawn, in order. */
const drawn = vi.hoisted(() => ({ whole: [] as boolean[] }));

vi.mock('../../Stage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../Stage')>();
  const { createElement: create } = await import('react');
  function CountedStage(props: Parameters<typeof actual.Stage>[0]) {
    drawn.whole.push(props.wholeText === true);
    return create(actual.Stage, props);
  }
  return { ...actual, Stage: CountedStage };
});

const PROJECT = PARCEL_PROJECT as Project;
const SHEET = sheetOfVersion(PROJECT, PARCEL_ANSWER);
/** An update version, so that there are notes of a last update to leave out. */
const BOARD: LoadedBoard = { version: updateVersion(), project: PROJECT, answer: PARCEL_ANSWER, sheet: SHEET, view: storyboardView(PROJECT, SHEET) };
/** Its second frame, `k2`, has an area with cards that hold texts. */
const STEPS_BOARD: LoadedBoard = { version: updateVersion(), project: STEPS_PROJECT, answer: STEPS_ANSWER, sheet: STEPS_SHEET, view: storyboardView(STEPS_PROJECT, STEPS_SHEET) };
const STOPS = reviewStops(PROJECT);
const [p1, p2, p3] = STOPS;
const NOTES = withNote([], 'v2', { scope: 'frame', target: 'p2' }, 'Bigger parcel', new Date('2026-12-19T10:00:00.000Z'));

function Harness({ board = BOARD, isViewOnly = false, initialNotes = NOTES, approvals = [] }: { board?: LoadedBoard; isViewOnly?: boolean; initialNotes?: StoryboardNote[]; approvals?: StoryboardApproval[] }) {
  const [notes, setNotes] = useState<StoryboardNote[]>(initialNotes);
  const [fixed] = useState<Omit<ReviewActions, 'notes'>>(() => ({
    approvals,
    scenes: PARCEL_SCENES,
    setNote: vi.fn(),
    writeNote: (note) => setNotes((list) => writeNote(list, note, new Date('2026-12-19T10:00:00.000Z'))),
    removeNote: vi.fn(),
    setApproved: vi.fn(),
    run: { state: { kind: 'idle' }, kept: 0, start: vi.fn(), update: vi.fn(), clear: vi.fn() },
    restore: vi.fn(),
  }));
  const actions = useMemo(() => ({ ...fixed, notes }), [fixed, notes]);
  return createElement(
    'div',
    null,
    createElement(TopBarMenu, { label: 'Versions', children: () => 'All versions' }),
    createElement(ReviewBoard, { board, actions: isViewOnly ? undefined : actions }),
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  render(createElement(Harness));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const pass = (seconds: number) => act(() => void vi.advanceTimersByTime(seconds * 1000));
const click = (name: string | RegExp, within_ = screen) => fireEvent.click(within_.getByRole('button', { name }));
const key = (target: Element | Window, name: string) => fireEvent.keyDown(target, { key: name });
const title = () => screen.getByRole('heading', { level: 2 }).textContent ?? '';
const band = () => screen.getByRole('navigation', { name: 'Frames' });
const tile = (label: string) => within(band()).getByRole('button', { name: new RegExp(`^Frame ${label.replace('.', '\\.')} `) });
const current = () => within(band()).getAllByRole('button').find((one) => one.getAttribute('aria-current') === 'true')?.getAttribute('aria-label') ?? '';
const frameNote = () => screen.queryByRole<HTMLTextAreaElement>('textbox', { name: /^Note on frame / });
const clock = () => screen.getByText(/^\d:\d\d \/ \d:\d\d$/).textContent;

/** Title, band and panel all show the frame with this label. */
function expectFrame(label: string): void {
  expect(title().startsWith(`${label} `)).toBe(true);
  expect(current().startsWith(`Frame ${label} `)).toBe(true);
  expect(frameNote()?.labels?.[0]?.textContent ?? frameNote()?.getAttribute('aria-label')).toContain(label);
}

describe('ReviewBoard', () => {
  it('opens with the player on the first frame, without building blocks or the notes of the last update', () => {
    expectFrame('1.1');
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Building blocks' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Notes of this update' })).toBeNull();
  });

  it('shows the same frame everywhere from the band, a dot, the arrow buttons and the arrow keys', () => {
    fireEvent.click(tile('2.1'));
    expectFrame('2.1');
    click(/^Go to frame 1\.2 /);
    expectFrame('1.2');
    click('Next frame');
    expectFrame('2.1');
    click('Previous frame');
    expectFrame('1.2');
    key(window, 'ArrowRight');
    expectFrame('2.1');
    key(window, 'ArrowLeft');
    expectFrame('1.2');
  });

  it('lets the band follow while it plays and unfold a folded scene, with no text field', () => {
    click('Fold scene 2');
    click('Play');
    expect(screen.queryByRole('textbox')).toBeNull();
    pass((p3?.startSeconds ?? 0) - (p1?.stillSeconds ?? 0) + 0.2);
    expect(title().startsWith('2.1 ')).toBe(true);
    expect(current().startsWith('Frame 2.1 ')).toBe(true);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('ends a pause in a move on the next frame, with its notes', () => {
    click('Play');
    pass(((p1?.endSeconds ?? 0) + (p2?.startSeconds ?? 0)) / 2);
    click('Pause');
    expect(title().startsWith('1.2 ')).toBe(true);
    pass(5);
    expectFrame('1.2');
    expect(frameNote()?.value).toBe('Bigger parcel');
  });

  it('types a space in a note without playing, and keeps the frame on an arrow in the tabs', () => {
    const box = screen.getByRole('textbox', { name: 'Note on frame 1.1' });
    expect(key(box, ' ')).toBe(true);
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
    key(screen.getByRole('tab', { name: 'Notes' }), 'ArrowLeft');
    expect(screen.getByRole('tab', { name: 'Blocks' }).getAttribute('aria-selected')).toBe('true');
    expect(title().startsWith('1.1 ')).toBe(true);
  });

  it('rests under All, where the keys do nothing and a click opens the frame', () => {
    click('Play');
    click('All');
    const grid = screen.getByRole('region', { name: 'All key frames' });
    expect(within(grid).getAllByRole('button')).toHaveLength(4);
    expect(screen.queryByRole('region', { name: 'Frame' })).toBeNull();
    pass(5);
    key(window, ' ');
    key(window, 'ArrowRight');
    pass(5);
    expect(current().startsWith('Frame 1.1 ')).toBe(true);
    fireEvent.click(within(grid).getByRole('button', { name: /^Frame 2\.1 / }));
    expectFrame('2.1');
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
  });

  it('focuses the tile of a frame opened from All by keyboard', () => {
    click('All');
    const pressed = within(screen.getByRole('region', { name: 'All key frames' })).getByRole('button', { name: /^Frame 2\.1 / });
    pressed.focus();
    fireEvent.click(pressed);
    expect(document.activeElement).toBe(tile('2.1'));
    // Also when its scene was folded.
    click('Fold scene 2');
    click('All');
    const again = within(screen.getByRole('region', { name: 'All key frames' })).getByRole('button', { name: /^Frame 2\.1 / });
    again.focus();
    fireEvent.click(again);
    expect(document.activeElement).toBe(tile('2.1'));
    // Between the two layouts the focus stays on the button pressed.
    click('All');
    const one = screen.getByRole('button', { name: 'One frame' });
    one.focus();
    fireEvent.click(one);
    expect(document.activeElement).toBe(one);
  });

  it('plays on Space on a tile, a dot and the arrow buttons', () => {
    for (const button of [tile('1.2'), screen.getByRole('button', { name: /^Go to frame 1\.2 / }), screen.getByRole('button', { name: 'Next frame' }), screen.getByRole('button', { name: 'Previous frame' })]) {
      expect(key(button, ' ')).toBe(false);
      expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
      key(button, ' ');
      expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
    }
  });

  it('opens Enlarge and closes it with Esc, keeping the time and the frame', () => {
    fireEvent.click(tile('2.1'));
    const time = clock();
    click(/Enlarge/);
    expect(screen.getByRole('dialog', { name: 'Frame, enlarged' })).toBeTruthy();
    key(window, 'Escape');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(clock()).toBe(time);
    expectFrame('2.1');
  });

  it('plays the move into the frame shown', () => {
    fireEvent.click(tile('2.1'));
    fireEvent.click(screen.getByRole('tab', { name: 'Motion' }));
    const time = clock();
    click('Play this move');
    expect(clock()).not.toBe(time);
    pass(5);
    expect(title().startsWith('2.1 ')).toBe(true);
    expect(clock()).toBe(time);
  });

  it("does not draw the band's stills again while the story plays", () => {
    click('Play');
    pass(0.1);
    drawn.whole.length = 0;
    // In steps, so that every one is drawn.
    for (let at = 0; at < (p2?.startSeconds ?? 0) + 0.2; at += 0.2) pass(0.2);
    expect(title().startsWith('1.2 ')).toBe(true);
    expect(drawn.whole.length).toBeGreaterThan(5);
    expect(drawn.whole.filter(Boolean)).toEqual([]);
  });
});

describe('ReviewBoard scenes and notes', () => {
  const sceneTitle = (name: RegExp) => within(band()).getByRole('button', { name });
  const ROAD = /^2 On the road/;
  const sceneField = () => screen.queryByRole('textbox', { name: 'Note on scene 2 · On the road' });

  it('selects a scene on its first frame, also from All and while it plays', () => {
    fireEvent.click(sceneTitle(ROAD));
    expect(title().startsWith('2.1 ')).toBe(true);
    expect(sceneField()).toBeTruthy();
    expect(sceneTitle(ROAD).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(tile('1.1'));
    expect(sceneTitle(ROAD).getAttribute('aria-pressed')).toBe('false');
    click('All');
    fireEvent.click(sceneTitle(ROAD));
    expect(screen.queryByRole('region', { name: 'All key frames' })).toBeNull();
    expect(sceneField()).toBeTruthy();
    fireEvent.click(tile('1.1'));
    click('Play');
    fireEvent.click(sceneTitle(ROAD));
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
    expect(sceneField()).toBeTruthy();
  });

  it('stays on the frame shown when it is in the scene', () => {
    fireEvent.click(tile('2.2'));
    fireEvent.click(sceneTitle(ROAD));
    expect(title().startsWith('2.2 ')).toBe(true);
    expect(sceneField()).toBeTruthy();
  });

  it('selects the frame shown on a click on its tile, which ends the selection of its scene', () => {
    fireEvent.click(sceneTitle(ROAD));
    fireEvent.click(tile('2.1'));
    expect(sceneTitle(ROAD).getAttribute('aria-pressed')).toBe('false');
    expectFrame('2.1');
    expect(screen.getByRole('button', { name: /^Frame 2\.1$/ }).getAttribute('aria-current')).toBe('true');
    // Another frame only opens.
    fireEvent.click(screen.getByRole('tab', { name: 'Script' }));
    fireEvent.click(tile('1.1'));
    expect(screen.getByRole('tab', { name: 'Script' }).getAttribute('aria-selected')).toBe('true');
  });

  it('shows no pin, list, field or selected scene while it plays', () => {
    const on = { frameId: 'p1', part: elementRef('warehouse') };
    const initialNotes = addNote([], { id: 'n-1', versionId: 'v2', reach: { scope: 'story' }, on, text: 'Calmer' }, new Date('2026-12-19T10:00:00.000Z'));
    cleanup();
    render(createElement(Harness, { initialNotes }));
    const shown = () => [
      screen.queryAllByRole('button', { name: /^Note 1 on / }).length,
      screen.queryAllByRole('heading', { name: 'Whole story' }).length,
      screen.queryAllByRole('textbox').length,
      within(band()).queryAllByRole('button', { name: /^1 In the warehouse/, pressed: true }).length,
    ];
    fireEvent.click(sceneTitle(/^1 In the warehouse/));
    expect(shown()).toEqual([1, 1, 1, 1]);
    click('Play');
    expect(shown()).toEqual([0, 0, 0, 0]);
    click('Pause');
    expect(shown()).toEqual([1, 1, 1, 1]);
  });
});

describe('ReviewBoard selection', () => {
  const PICTURE = { width: 1000, height: 562.5 };
  const LABEL = elementRef('brief--label');
  const layer = () => screen.queryByRole('group', { name: /^Parts of frame / });
  const pressed = () => within(layer() as HTMLElement).queryAllByRole('button', { pressed: true }).map((one) => one.dataset.part);
  /** Clicks the picture of `k2` in the middle of a part. */
  const clickPart = (ref: FramePartRef) => {
    const { box } = partOf(stepsParts('k2'), ref);
    fireEvent.click(layer() as HTMLElement, { clientX: (box.x + box.width / 2) * PICTURE.width, clientY: (box.y + box.height / 2) * PICTURE.height });
  };

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, PICTURE.width, PICTURE.height));
    cleanup();
    render(createElement(Harness, { board: STEPS_BOARD }));
    fireEvent.click(tile('1.2'));
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the notes when a part is selected, from another tab', () => {
    fireEvent.click(screen.getByRole('tab', { name: 'Script' }));
    clickPart(LABEL);
    expect(pressed()).toEqual(['element:brief']);
    expect(screen.getByRole('tab', { name: 'Notes' }).getAttribute('aria-selected')).toBe('true');
  });

  it('plays on Space after a click on the picture, and keeps the selection when it rests on the same frame', () => {
    clickPart(LABEL);
    key(document.activeElement ?? document.body, ' ');
    expect(layer()).toBeNull();
    click('Pause');
    expect(pressed()).toEqual(['element:brief']);
  });

  it('has no parts to select while a move ends and in All', () => {
    click('Previous frame');
    click('Play');
    const [first, second] = reviewStops(STEPS_PROJECT);
    pass(((first?.endSeconds ?? 0) + (second?.startSeconds ?? 0)) / 2 - (first?.stillSeconds ?? 0));
    click('Pause');
    expect(title().startsWith('1.2 ')).toBe(true);
    expect(layer()).toBeNull();
    pass(5);
    expect(layer()).not.toBeNull();
    click('All');
    expect(layer()).toBeNull();
  });

  it('ends the selection on another frame', () => {
    clickPart(LABEL);
    key(window, 'ArrowRight');
    key(window, 'ArrowLeft');
    expect(title().startsWith('1.2 ')).toBe(true);
    expect(pressed()).toEqual([]);
  });

  it('takes Esc for a menu, then for each level of the selection, then for Enlarge', () => {
    click(/Enlarge/);
    clickPart(LABEL);
    clickPart(LABEL);
    expect(pressed()).toEqual(['element:brief--label']);
    // One that a field took for itself does nothing more.
    const field = screen.getByRole('textbox', { name: 'Note on Brief, frame 1.2' });
    const take = (event: Event) => event.preventDefault();
    field.addEventListener('keydown', take);
    key(field, 'Escape');
    field.removeEventListener('keydown', take);
    expect(pressed()).toEqual(['element:brief--label']);
    const menu = document.querySelector<HTMLButtonElement>('button[aria-expanded="false"]');
    if (menu) fireEvent.click(menu);
    expect(screen.getByText('All versions')).toBeTruthy();
    key(document.body, 'Escape');
    expect(screen.queryByText('All versions')).toBeNull();
    expect(pressed()).toEqual(['element:brief--label']);
    for (const next of [elementRef('brief'), areaRef('rail')]) {
      key(document.body, 'Escape');
      expect(pressed()).toEqual([`${next.kind}:${next.id}`]);
    }
    key(document.body, 'Escape');
    expect(pressed()).toEqual([]);
    expect(screen.getByRole('dialog')).toBeTruthy();
    key(document.body, 'Escape');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('goes from a part into the note with N, also from another tab, and back with Esc', () => {
    fireEvent.click(screen.getByRole('tab', { name: 'Script' }));
    const part = within(layer() as HTMLElement).getByRole('button', { name: /^The brief step/ });
    part.focus();
    key(part, 'n');
    const field = screen.getByRole('textbox', { name: 'Note on The brief step, frame 1.2' });
    expect(document.activeElement).toBe(field);
    key(field, 'Escape');
    expect(document.activeElement).toBe(part);
    expect(pressed()).toEqual(['element:brief']);
  });

  it('goes to the approval of an approved frame with N, and back with Esc', () => {
    cleanup();
    render(createElement(Harness, { board: STEPS_BOARD, approvals: [{ versionId: 'v2', frameId: 'k2', at: '2026-12-19T10:00:00.000Z' }] }));
    fireEvent.click(tile('1.2'));
    const part = within(layer() as HTMLElement).getByRole('button', { name: /^The brief step/ });
    part.focus();
    key(part, 'n');
    const approval = screen.getByRole('button', { name: 'Take back approval' });
    expect(document.activeElement).toBe(approval);
    key(approval, 'Escape');
    expect(document.activeElement).toBe(part);
    expect(pressed()).toEqual(['element:brief']);
  });

  describe('enlarged', () => {
    const popup = () => screen.queryByRole('group', { name: 'Note' });
    const field = () => screen.getByRole<HTMLTextAreaElement>('textbox');
    beforeEach(() => click(/Enlarge/));

    it('has the note in a pop-up beside the part, as the only field, and in the list after closing', () => {
      expect(popup()).toBeNull();
      expect(screen.queryByRole('textbox')).toBeNull();
      clickPart(LABEL);
      expect(within(popup() as HTMLElement).getByRole('textbox')).toBe(field());
      fireEvent.change(field(), { target: { value: 'Orange border' } });
      click(/Close/);
      expect(popup()).toBeNull();
      expect(within(screen.getByRole('tabpanel')).getByRole('textbox')).toBe(field());
      expect(within(screen.getByRole('region', { name: 'This frame' })).getByText('Orange border')).toBeTruthy();
      click(/Enlarge/);
      expect(within(popup() as HTMLElement).getByRole('textbox')).toBe(field());
      expect(field().value).toBe('Orange border');
    });

    it('writes on the frame from its button, with the cursor in the field, and closes with Done', () => {
      click('Note on this frame');
      expect(document.activeElement).toBe(field());
      expect(field().getAttribute('aria-label')).toBe('Note on frame 1.2');
      click('Done');
      expect(popup()).toBeNull();
      expect(document.activeElement?.getAttribute('data-part')).toBeTruthy();
      expect(screen.getByRole('dialog')).toBeTruthy();
    });

    it('closes the pop-up with Esc, and Enlarge with the next', () => {
      click('Note on this frame');
      key(field(), 'Escape');
      expect(popup()).not.toBeNull();
      key(document.activeElement ?? document.body, 'Escape');
      expect(popup()).toBeNull();
      expect(screen.getByRole('dialog')).toBeTruthy();
      key(document.activeElement ?? document.body, 'Escape');
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('closes on another frame, with the focus on a part of it, and shows none while it plays', async () => {
      clickPart(LABEL);
      const done = screen.getByRole('button', { name: 'Done' });
      done.focus();
      key(done, 'ArrowRight');
      await act(async () => {});
      expect(title().startsWith('1.3 ')).toBe(true);
      expect(popup()).toBeNull();
      expect(layer()?.contains(document.activeElement)).toBe(true);
      key(window, 'ArrowLeft');
      clickPart(LABEL);
      click('Play');
      expect(popup()).toBeNull();
      expect(screen.queryByRole('button', { name: 'Note on this frame' })).toBeNull();
    });
  });

  it('selects nothing in a view without actions', () => {
    cleanup();
    render(createElement(Harness, { board: STEPS_BOARD, isViewOnly: true }));
    expect(title()).not.toBe('');
    expect(layer()).toBeNull();
  });
});
