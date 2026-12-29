// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ConnectedAppsAnswer } from '@/lib/server/connected-apps';
import { ConnectedApps } from '../ConnectedApps';

const disconnect = vi.fn<(id: string) => Promise<boolean>>();
const CLAUDE = { clientId: 'a', name: 'Claude Code', connectedAt: '2027-01-04T10:00:00Z' };
const CODEX = { clientId: 'b', name: 'Codex', connectedAt: '2027-01-03T10:00:00Z' };
const view = (answer: ConnectedAppsAnswer) => createElement(ConnectedApps, { answer, disconnect });
const button = (name: string): HTMLElement => screen.getByRole('button', { name });
const says = (text: string): Promise<void> => waitFor(() => expect(screen.getByRole('status').textContent).toBe(text));

beforeEach(() => void disconnect.mockReset().mockResolvedValue(true));
afterEach(cleanup);

it('says which app is out, also after its row went away', async () => {
  const { rerender } = render(view({ kind: 'ready', apps: [CLAUDE] }));
  await userEvent.click(button('Disconnect Claude Code'));
  expect(disconnect).toHaveBeenCalledExactlyOnceWith('a');
  rerender(view({ kind: 'ready', apps: [] }));
  await says('Claude Code is disconnected.');
  expect(screen.getByText('No app is connected yet.')).toBeTruthy();
  // The button with the focus is gone, and the keyboard goes on from here.
  expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Connected apps' }));
});

it.each([
  ['says no', () => Promise.resolve(false)],
  ['does not answer', () => Promise.reject(new Error('no network'))],
])('keeps the row when the site %s', async (_, answer) => {
  disconnect.mockImplementation(answer);
  render(view({ kind: 'ready', apps: [CLAUDE] }));
  await userEvent.click(button('Disconnect Claude Code'));
  await says('Claude Code could not be disconnected. Try again.');
  expect(button('Disconnect Claude Code').hasAttribute('disabled')).toBe(false);
});

it('does nothing on a second click while it runs', async () => {
  disconnect.mockReturnValue(new Promise(() => {}));
  render(view({ kind: 'ready', apps: [CLAUDE, CODEX] }));
  await userEvent.dblClick(button('Disconnect Claude Code'));
  await userEvent.click(button('Disconnect Codex'));
  expect(disconnect).toHaveBeenCalledExactlyOnceWith('a');
});

it('says when the apps were not loaded', () => {
  render(view({ kind: 'failed' }));
  expect(screen.getByText('Your connected apps could not be loaded. Try again in a moment.')).toBeTruthy();
  expect(screen.queryByText('No app is connected yet.')).toBeNull();
});
