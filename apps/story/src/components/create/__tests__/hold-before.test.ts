// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, type FakeRoute } from './fake-api';
import { noteField, openFrame, openVersions } from './review-page';
import { PLAIN, RENAMED, showVersion, UPDATED, type Shown } from './update-page-host';

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const holdButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Hold to see before' });
const before = () => screen.queryByRole('img', { name: /^Before, v1: / });
const beforeName = () => before()?.getAttribute('aria-label');

async function ready(shown: Shown = UPDATED) {
  const user = await showVersion(shown);
  await waitFor(() => expect(holdButton().disabled).toBe(false), { timeout: 5_000 });
  return user;
}

describe('Hold to see before', () => {
  it('shows the frame of the version before while the pointer holds the button', async () => {
    const user = await ready();
    await openFrame(user, '2.1');
    fireEvent.pointerDown(holdButton(), { button: 0 });
    expect(beforeName()).toBe('Before, v1: Frame 2.1 To the door');
    expect(holdButton().getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Before · v1')).toBeTruthy();
    fireEvent.click(holdButton(), { detail: 1 });
    expect(before()).not.toBeNull();
    fireEvent.pointerUp(window);
    expect(before()).toBeNull();
  });

  it.each([
    ['Space on the button', '{ >}', '{/ }', true],
    ['Enter on the button', '{Enter>}', '{/Enter}', true],
    ['B on the page', '{b>}', '{/b}', false],
  ])('shows it while %s is held', async (_name, down, up, onButton) => {
    const user = await ready();
    if (onButton) holdButton().focus();
    await user.keyboard(down);
    expect(before()).not.toBeNull();
    await user.keyboard(up);
    expect(before()).toBeNull();
  });

  it('shows it while Shift+B is held', async () => {
    await ready();
    fireEvent.keyDown(document.body, { key: 'B', shiftKey: true });
    expect(before()).not.toBeNull();
    fireEvent.keyUp(document.body, { key: 'B', shiftKey: true });
    expect(before()).toBeNull();
  });

  it('starts once for a held B', async () => {
    await ready();
    fireEvent.keyDown(document.body, { key: 'b' });
    expect(fireEvent.keyDown(document.body, { key: 'b', repeat: true })).toBe(false);
    expect(before()).not.toBeNull();
    fireEvent.keyUp(document.body, { key: 'b' });
    expect(before()).toBeNull();
  });

  it('turns on and off by a press without pointer or key', async () => {
    await ready();
    fireEvent.click(holdButton());
    expect(before()).not.toBeNull();
    fireEvent.click(holdButton());
    expect(before()).toBeNull();
  });

  it('leaves B to the note field, an open menu and Ctrl', async () => {
    const user = await ready();
    await user.click(screen.getByRole('button', { name: /^The warehouse/ }));
    expect(fireEvent.keyDown(noteField(), { key: 'b' })).toBe(true);
    expect(before()).toBeNull();
    noteField().blur();
    fireEvent.keyDown(document.body, { key: 'b', ctrlKey: true });
    expect(before()).toBeNull();
    await openVersions(user);
    await user.keyboard('{b>}');
    expect(before()).toBeNull();
  });

  it('keeps the tab and the selection, and says when nothing changed', async () => {
    const user = await ready();
    await user.click(screen.getByRole('button', { name: /^The warehouse/ }));
    await user.click(screen.getByRole('tab', { name: 'Script' }));
    await user.keyboard('{b>}');
    expect(screen.getByText('Before · v1 · no change')).toBeTruthy();
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Script');
    await user.keyboard('{/b}');
    expect(screen.getByRole('button', { name: /^The warehouse/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('says when a frame is new, and shows the next frame as it is now', async () => {
    const user = await ready(RENAMED);
    await openFrame(user, '2.1');
    await user.keyboard('{b>}');
    expect(before()).not.toBeNull();
    await user.keyboard('{ArrowRight}');
    expect(before()).toBeNull();
    await user.keyboard('{/b}');
    await openFrame(user, '2.2');
    await waitFor(() => expect(holdButton().disabled).toBe(false));
    await user.keyboard('{b>}');
    expect(screen.getByText('This frame is new in v2.')).toBeTruthy();
    expect(before()).toBeNull();
  });

  it('works in the enlarged frame', async () => {
    const user = await ready();
    await user.click(screen.getByRole('button', { name: 'Enlarge' }));
    const dialog = screen.getByRole('dialog', { name: 'Frame, enlarged' });
    fireEvent.pointerDown(within(dialog).getByRole('button', { name: 'Hold to see before' }), { button: 0 });
    expect(within(dialog).getByRole('img', { name: /^Before, v1: / })).toBeTruthy();
  });

  it('is off while the story plays', async () => {
    const user = await ready();
    await user.click(within(screen.getByRole('region', { name: 'Frame' })).getByRole('button', { name: 'Play' }));
    expect([holdButton().disabled, holdButton().title]).toEqual([true, 'Pause to see the frame before.']);
    // B is left to the browser and starts nothing.
    expect(fireEvent.keyDown(document.body, { key: 'b', code: 'KeyB' })).toBe(true);
    expect(before()).toBeNull();
  });

  it.each([
    ['loads', (() => new Promise<Response>(() => undefined)) as FakeRoute, 'Version v1 is loading.'],
    ['failed', (() => jsonResponse({ error: 'Not there.' }, 500)) as FakeRoute, 'Not there.'],
  ])('is off while the version before %s', async (_name, route, title) => {
    await showVersion(UPDATED, route);
    await waitFor(() => expect(holdButton().title).toBe(title));
    expect(holdButton().disabled).toBe(true);
  });

  it('is not there on a storyboard that is no update', async () => {
    await showVersion(PLAIN);
    expect(screen.queryByRole('button', { name: 'Hold to see before' })).toBeNull();
  });
});
