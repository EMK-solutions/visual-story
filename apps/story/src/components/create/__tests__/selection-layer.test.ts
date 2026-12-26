// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FramePart, FramePartRef } from '@visual-flow/story-core';
import { createElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { picturePlace, type PicturePlace } from '../picture-place';
import { SelectionLayer } from '../SelectionLayer';
import { areaRef, elementRef, partOf, STEPS_PROJECT, stepsParts } from './steps-parts';

type FrameId = 'k2' | 'k3';
const PARTS = { k2: stepsParts('k2'), k3: stepsParts('k3') };
const WHOLE = picturePlace(STEPS_PROJECT, 'k2');
const SIZE = { width: 1000, height: 562.5 };
const onSelect = vi.fn<(part: FramePartRef | null) => void>();
const onWriteNote = vi.fn();

/** Selects what the layer asks for; *Next* stands for the player's keys, *Out* for *Esc*. */
function Host() {
  const [frameId, setFrameId] = useState<FrameId>('k2');
  const [selected, setSelected] = useState<FramePartRef | null>(null);
  const select = (part: FramePartRef | null) => {
    onSelect(part);
    setSelected(part);
  };
  const next = () => {
    setFrameId('k3');
    setSelected(null);
  };
  return createElement(
    'div',
    { onKeyDown: (event: React.KeyboardEvent) => event.key === 'ArrowRight' && next() },
    createElement(SelectionLayer, { frameId, label: frameId === 'k2' ? '1.2' : '1.3', parts: PARTS[frameId], place: WHOLE, selected, onSelect: select, onWriteNote }),
    createElement('button', { type: 'button', onClick: () => setSelected(areaRef('rail')) }, 'Select the rail'),
    createElement('button', { type: 'button', onClick: next }, 'Next'),
  );
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, SIZE.width, SIZE.height));
  render(createElement(Host));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  onSelect.mockReset();
  onWriteNote.mockReset();
});

const layer = () => screen.getByRole('group', { name: /^Parts of frame / });
const at = (x: number, y: number) => ({ clientX: x * SIZE.width, clientY: y * SIZE.height });
const middle = ({ box }: FramePart) => at(box.x + box.width / 2, box.y + box.height / 2);
const k2 = (ref: FramePartRef) => partOf(PARTS.k2, ref);
const BRIEF = k2(elementRef('brief'));
const LABEL = k2(elementRef('brief--label'));
/** In the rail, between the first two cards. */
const GAP = at((BRIEF.box.x + BRIEF.box.width + k2(elementRef('call')).box.x) / 2, BRIEF.box.y + BRIEF.box.height / 2);

const part = (name: string) => screen.getByRole('button', { name });
const pressed = () => screen.getAllByRole('button', { pressed: true }).map((one) => one.getAttribute('aria-label'));
const hovered = () => document.querySelector('[data-hovered]')?.getAttribute('aria-label') ?? null;
const lastSelected = () => onSelect.mock.lastCall?.[0]?.id ?? null;

describe('SelectionLayer by pointer', () => {
  it('selects a card, and its text with a second click', () => {
    fireEvent.click(layer(), middle(LABEL));
    expect(pressed()).toEqual(['The brief step, 2 parts inside']);
    fireEvent.click(layer(), middle(LABEL));
    expect(pressed()).toEqual(['Brief']);
    fireEvent.click(layer(), middle(LABEL));
    expect(lastSelected()).not.toBeNull();
  });

  it('selects the area between its cards, and nothing outside', () => {
    fireEvent.click(layer(), GAP);
    expect(pressed()).toEqual(['Rail, area, 4 parts inside']);
    fireEvent.click(layer(), at(0.005, 0.005));
    expect(onSelect).toHaveBeenLastCalledWith(null);
    expect(screen.queryAllByRole('button', { pressed: true })).toEqual([]);
  });

  it('names what the next click reaches, also after a click and a selection made elsewhere', () => {
    fireEvent.mouseMove(layer(), middle(LABEL));
    expect(hovered()).toBe('The brief step, 2 parts inside');
    fireEvent.click(layer(), middle(LABEL));
    expect(hovered()).toBe('Brief');
    fireEvent.click(part('Select the rail'));
    expect(hovered()).toBe('The brief step, 2 parts inside');
    fireEvent.mouseLeave(layer());
    expect(hovered()).toBeNull();
  });

  it('does nothing while the picture has no size', () => {
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue(new DOMRect(0, 0, 0, 0));
    fireEvent.mouseMove(layer(), middle(BRIEF));
    fireEvent.click(layer(), middle(BRIEF));
    expect(hovered()).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe('SelectionLayer by keyboard', () => {
  it('is one Tab stop, with the keys described', async () => {
    const user = userEvent.setup();
    await user.tab();
    expect(document.activeElement).toBe(part('Header, area, 1 part inside'));
    await user.tab();
    expect(document.activeElement).toBe(part('Select the rail'));
    expect(document.getElementById(layer().getAttribute('aria-describedby') ?? '')?.textContent).toContain('Enter selects a part');
  });

  it('selects an area, a card and a text with Enter, Down and Up', async () => {
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard('{Enter}');
    expect(pressed()).toEqual(['Header, area, 1 part inside']);
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(pressed()).toEqual(['Rail, area, 4 parts inside']);
    await user.keyboard('{Enter}');
    expect(pressed()).toEqual(['The brief step, 2 parts inside']);
    await user.keyboard('{Enter}{ArrowDown}');
    expect(pressed()).toEqual(['Brief']);
    expect(document.activeElement).toBe(part('Brief'));
    onSelect.mockClear();
    await user.keyboard('{Enter}{ArrowDown}');
    expect(onSelect).not.toHaveBeenCalled();
    await user.keyboard('{ArrowUp}');
    expect(pressed()).toEqual(['01']);
    expect(document.activeElement).toBe(part('01'));
  });

  it('presses a part with Space', async () => {
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard(' ');
    expect(pressed()).toEqual(['Header, area, 1 part inside']);
  });

  it('takes N at its place on a keyboard with another alphabet', () => {
    expect(fireEvent.keyDown(part('Pen'), { key: '\u0442', code: 'KeyN' })).toBe(false);
    expect(pressed()).toEqual(['Pen']);
  });

  it('handles Up, Down and N, and leaves the keys of the player, also with Ctrl', () => {
    const header = part('Header, area, 1 part inside');
    for (const key of ['ArrowUp', 'ArrowDown', 'n']) expect(fireEvent.keyDown(header, { key })).toBe(false);
    expect(onWriteNote).toHaveBeenCalledTimes(1);
    for (const key of ['ArrowLeft', 'PageUp', 'PageDown', ' ', 'Enter', 'Escape']) expect(fireEvent.keyDown(header, { key })).toBe(true);
    expect(fireEvent.keyDown(header, { key: 'n', ctrlKey: true })).toBe(true);
    expect(onWriteNote).toHaveBeenCalledTimes(1);
  });

  it('selects a part that only has the focus on N, before it asks for the note', () => {
    part('Pen').focus();
    fireEvent.keyDown(part('Pen'), { key: 'n' });
    expect(pressed()).toEqual(['Pen']);
    expect(onSelect.mock.invocationCallOrder[0]).toBeLessThan(onWriteNote.mock.invocationCallOrder[0] ?? 0);
    fireEvent.keyDown(part('Pen'), { key: 'N' });
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onWriteNote).toHaveBeenCalledTimes(2);
  });

  it('does not run through the levels while Enter is held down', () => {
    expect(fireEvent.keyDown(part('Header, area, 1 part inside'), { key: 'Enter', repeat: true })).toBe(false);
  });

  it('moves the focus with the selection only when it was on a part', () => {
    const button = part('Select the rail');
    button.focus();
    fireEvent.click(button);
    expect(document.activeElement).toBe(button);
    part('Header, area, 1 part inside').focus();
    fireEvent.click(layer(), middle(LABEL));
    expect(document.activeElement).toBe(part('The brief step, 2 parts inside'));
  });

  it('goes on in the new frame after a key of the player', () => {
    part('Pen').focus();
    fireEvent.keyDown(part('Pen'), { key: 'ArrowRight' });
    expect(layer().getAttribute('aria-label')).toBe('Parts of frame 1.3');
    expect(document.activeElement).toBe(part('Header, area, 1 part inside'));
  });

  it('does not take Shift with an arrow for a key of the player', () => {
    part('Pen').focus();
    fireEvent.keyDown(part('Pen'), { key: 'ArrowLeft', shiftKey: true });
    fireEvent.click(part('Next'));
    expect(layer().getAttribute('aria-label')).toBe('Parts of frame 1.3');
    expect(document.activeElement).not.toBe(part('Header, area, 1 part inside'));
  });

  it('leaves the focus alone when the frame changes by a button', () => {
    const next = part('Next');
    fireEvent.keyDown(part('Pen'), { key: 'ArrowLeft' });
    part('Pen').focus();
    next.focus();
    fireEvent.click(next);
    expect(document.activeElement).toBe(next);
  });
});

describe('SelectionLayer on a picture with a speaker', () => {
  const BESIDE: PicturePlace = { viewport: { x: 0.4, y: 0, width: 0.6, height: 1 }, slot: { x: 0, y: 0, width: 0.4, height: 1 } };
  const OVER: PicturePlace = { viewport: { x: 0, y: 0, width: 1, height: 1 }, slot: { x: 0, y: 0.5, width: 0.3, height: 0.5 } };
  const FULL: PicturePlace = { viewport: { x: 0, y: 0, width: 1, height: 1 }, slot: { x: 0, y: 0, width: 1, height: 1 } };
  /** The left three quarters, as shares of the animation. */
  const WIDE: FramePart = { ...BRIEF, box: { x: 0, y: 0, width: 0.75, height: 1 }, children: [] };

  function show(place: PicturePlace, parts: readonly FramePart[] = [WIDE]) {
    cleanup();
    const { viewport } = place;
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
      const isView = this.dataset.testid === 'parts-view';
      return isView
        ? new DOMRect(viewport.x * SIZE.width, viewport.y * SIZE.height, viewport.width * SIZE.width, viewport.height * SIZE.height)
        : new DOMRect(0, 0, SIZE.width, SIZE.height);
    });
    render(createElement(SelectionLayer, { frameId: 'k2', label: '1.2', parts, place, selected: null, onSelect, onWriteNote }));
  }
  /** Points at a place of the picture and clicks it: the part hovered, and the one selected. */
  function clickAt(x: number, y: number) {
    fireEvent.mouseMove(layer(), at(x, y));
    fireEvent.click(layer(), at(x, y));
    expect(onSelect).toHaveBeenCalledTimes(1);
    return { hovered: hovered(), selected: lastSelected() };
  }

  it('finds the part at its place in the animation', () => {
    show(BESIDE);
    const view = screen.getByTestId('parts-view');
    expect([view.style.left, view.style.top, view.style.width, view.style.height]).toEqual(['40%', '0%', '60%', '100%']);
    expect(view.contains(part(WIDE.name))).toBe(true);
    expect(clickAt(0.7, 0.5)).toEqual({ hovered: WIDE.name, selected: WIDE.id });
  });

  it.each([
    ['past the part', BESIDE, 0.95, 0.5],
    ['beside the animation', BESIDE, 0.2, 0.5],
    ['on the speaker over the animation', OVER, 0.1, 0.8],
  ])('reaches no part %s', (_, place, x, y) => {
    show(place);
    expect(clickAt(x, y)).toEqual({ hovered: null, selected: null });
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it('reaches the part above the corner of the speaker', () => {
    show(OVER);
    expect(clickAt(0.1, 0.3).selected).toBe(WIDE.id);
  });

  it('selects the frame on a picture of the speaker alone, which has no Tab stop', () => {
    show(FULL, []);
    expect(clickAt(0.5, 0.5)).toEqual({ hovered: null, selected: null });
    expect(onSelect).toHaveBeenLastCalledWith(null);
    expect(layer().querySelector('[tabindex="0"]')).toBeNull();
  });
});
