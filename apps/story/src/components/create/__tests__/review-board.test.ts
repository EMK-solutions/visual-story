// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addNote } from '@/lib/storyboard-notes';
import { band, BOARD, click, clock, current, expectFrame, frameNote, Harness, key, pass, STOPS, stubPage, tile, title } from './board-host';
import { elementRef } from './steps-parts';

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

const listed = vi.hoisted(() => ({ times: 0 }));
vi.mock('../note-list', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../note-list')>();
  const noteGroups: typeof actual.noteGroups = (...args) => {
    listed.times += 1;
    return actual.noteGroups(...args);
  };
  return { ...actual, noteGroups };
});

const [p1, p2, p3] = STOPS;

beforeEach(() => {
  stubPage();
  render(createElement(Harness));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('ReviewBoard', () => {
  it('shows nothing for a version without key frames, and the page once there are some', () => {
    cleanup();
    const { rerender } = render(createElement(Harness, { board: { ...BOARD, view: { ...BOARD.view, scenes: [] } } }));
    expect(screen.queryByRole('navigation', { name: 'Frames' })).toBeNull();
    rerender(createElement(Harness, { board: BOARD }));
    expectFrame('1.1');
  });

  it('opens with the player on the first frame, on the Notes tab, without building blocks', () => {
    expectFrame('1.1');
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Building blocks' })).toBeNull();
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Notes');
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
    expect(screen.queryByRole('textbox', { name: /^Note on / })).toBeNull();
    pass((p3?.startSeconds ?? 0) - (p1?.stillSeconds ?? 0) + 0.2);
    expect(title().startsWith('2.1 ')).toBe(true);
    expect(current().startsWith('Frame 2.1 ')).toBe(true);
    expect(screen.queryByRole('textbox', { name: /^Note on / })).toBeNull();
  });

  it('ends a pause in a simulated move on the next frame, with its notes', () => {
    click('With speech timing');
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
    click('With speech timing');
    click('Play');
    pass(0.1);
    drawn.whole.length = 0;
    // In steps, so that every one is drawn.
    for (let at = 0; at < (p2?.startSeconds ?? 0) + 0.2; at += 0.2) pass(0.2);
    expect(title().startsWith('1.2 ')).toBe(true);
    expect(drawn.whole.length).toBeGreaterThan(5);
    expect(drawn.whole.filter(Boolean)).toEqual([]);
  });

  it('plays from still to still once the author has chosen Stills', () => {
    click('Stills');
    click('Play');
    drawn.whole.length = 0;
    for (let at = 0; at < (p2?.startSeconds ?? 0) + 0.2; at += 0.2) pass(0.2);
    expect(title().startsWith('1.2 ')).toBe(true);
    expect(drawn.whole.every(Boolean)).toBe(true);
  });

  it('turns to Motion only with Play', () => {
    const chosen = () => within(screen.getByRole('group', { name: 'Play as' })).getByRole('button', { pressed: true }).textContent;
    expect(chosen()).toBe('Stills');
    click('Play');
    expect(chosen()).toBe('Motion only');
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Captions' }).disabled).toBe(true);
  });

  it('keeps the keys after a click on a checkbox or the slider, and lets Space press the checkbox', () => {
    const captions = screen.getByRole('checkbox', { name: 'Captions' });
    expect(key(captions, ' ')).toBe(true);
    key(captions, 'ArrowRight');
    expectFrame('1.2');
    key(screen.getByRole('slider', { name: 'Time' }), 'ArrowRight');
    expectFrame('2.1');
  });

  it('has no notes while the slider is held, and settles on the frame it is let go on', () => {
    const slider = screen.getByRole('slider', { name: 'Time' });
    fireEvent.change(slider, { target: { value: String((p3?.startSeconds ?? 0) + 0.5) } });
    expect(title().startsWith('2.1 ')).toBe(true);
    expect(frameNote()).toBeNull();
    fireEvent.pointerUp(slider);
    expectFrame('2.1');
  });

  it('makes the list of notes once per frame, not on every tick', () => {
    click('Play');
    listed.times = 0;
    for (let at = 0; at < 0.6; at += 0.1) pass(0.1);
    expect(title().startsWith('1.1 ')).toBe(true);
    expect(listed.times).toBe(0);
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
    fireEvent.click(sceneTitle(ROAD));
    click('All');
    expect(sceneTitle(ROAD).getAttribute('aria-pressed')).toBe('false');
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
      screen.queryAllByRole('textbox', { name: /^Note on / }).length,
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
