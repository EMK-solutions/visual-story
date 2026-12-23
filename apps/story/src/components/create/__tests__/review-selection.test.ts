// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FramePartRef } from '@visual-flow/story-core';
import { reviewStops } from '../review-time';
import { click, Harness, key, pass, STEPS_BOARD, stubPage, tile, title } from './board-host';
import { areaRef, elementRef, partOf, STEPS_PROJECT, stepsParts } from './steps-parts';

describe('ReviewBoard selection', () => {
  const PICTURE = { width: 1000, height: 562.5 };
  const LABEL = elementRef('brief--label');
  const layer = () => screen.queryByRole('group', { name: /^Parts of frame / });
  const pressed = () => within(layer() as HTMLElement).queryAllByRole('button', { pressed: true }).map((one) => one.dataset.part);
  const tabOpen = () => screen.getByRole('tab', { selected: true }).textContent;
  /** Clicks the picture of `k2` in the middle of a part. */
  const clickPart = (ref: FramePartRef) => {
    const { box } = partOf(stepsParts('k2'), ref);
    fireEvent.click(layer() as HTMLElement, { clientX: (box.x + box.width / 2) * PICTURE.width, clientY: (box.y + box.height / 2) * PICTURE.height });
  };

  beforeEach(() => {
    stubPage();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, PICTURE.width, PICTURE.height));
    render(createElement(Harness, { board: STEPS_BOARD }));
    fireEvent.click(tile('1.2'));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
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

  it('has no parts to select while a simulated move ends and in All', () => {
    click('With speech timing');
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

  it('leaves the selection and the tab alone on Esc in a field', () => {
    clickPart(LABEL);
    fireEvent.click(screen.getByRole('tab', { name: 'Blocks' }));
    const note = screen.getAllByRole('button', { name: 'Note' })[0];
    if (note) fireEvent.click(note);
    for (const field of [screen.getByRole('textbox', { name: /^Note on building block / }), screen.getByRole('textbox', { name: 'Storyboard name' })]) {
      field.focus();
      key(field, 'Escape');
      expect(document.activeElement).toBe(field);
      expect(pressed()).toEqual(['element:brief']);
      expect(tabOpen()).toBe('Blocks');
    }
  });

  it('goes out of the selection on Esc without changing the tab, one level while it is held down', () => {
    clickPart(LABEL);
    fireEvent.click(screen.getByRole('tab', { name: 'Script' }));
    key(document.body, 'Escape');
    fireEvent.keyDown(document.body, { key: 'Escape', repeat: true });
    expect(pressed()).toEqual(['area:rail']);
    expect(tabOpen()).toBe('Script');
  });

  it('goes to the note on the selection with N after a click by pointer, from another tab', () => {
    clickPart(LABEL);
    const script = screen.getByRole('tab', { name: 'Script' });
    fireEvent.click(script);
    script.focus();
    expect(key(script, 'n')).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Note on The brief step, frame 1.2' }));
  });

  it('goes to the note on the frame with N while nothing is selected', () => {
    key(document.body, 'n');
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Note on frame 1.2' }));
    expect(screen.getByRole('tab', { name: 'Notes' }).getAttribute('aria-selected')).toBe('true');
  });

  it('leaves N to a field and to an open menu, and does nothing with it while the story plays or under All', () => {
    const name = screen.getByRole('textbox', { name: 'Storyboard name' });
    name.focus();
    expect(key(name, 'n')).toBe(true);
    const menu = screen.getByRole('button', { name: /^Versions/ });
    menu.focus();
    fireEvent.click(menu);
    expect(key(menu, 'n')).toBe(true);
    expect(document.activeElement).toBe(menu);
    fireEvent.click(menu);
    click('Play');
    expect(key(document.body, 'n')).toBe(true);
    click('Pause');
    click('All');
    expect(key(document.body, 'n')).toBe(true);
  });

  it('shows the note of a part selected before with N on it, from another tab', () => {
    clickPart(LABEL);
    fireEvent.click(screen.getByRole('tab', { name: 'Script' }));
    const part = within(layer() as HTMLElement).getByRole('button', { name: /^The brief step/ });
    part.focus();
    key(part, 'n');
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Note on The brief step, frame 1.2' }));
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
    const field = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: /^Note on / });
    beforeEach(() => click(/Enlarge/));

    it('has the note in a pop-up beside the part, as the only field, and in the list after closing', () => {
      expect(popup()).toBeNull();
      expect(screen.queryByRole('textbox', { name: /^Note on / })).toBeNull();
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

    it('opens the note on the frame with N, and the note on a part selected by pointer', () => {
      key(document.activeElement ?? document.body, 'n');
      expect(document.activeElement).toBe(field());
      expect(field().getAttribute('aria-label')).toBe('Note on frame 1.2');
      key(field(), 'Escape');
      clickPart(LABEL);
      screen.getByRole('button', { name: 'Play' }).focus();
      key(document.activeElement ?? document.body, 'n');
      expect(document.activeElement).toBe(field());
      expect(field().getAttribute('aria-label')).toBe('Note on The brief step, frame 1.2');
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
