// @vitest-environment jsdom
import { fireEvent, cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardDoc, StoryboardSave, StoryboardScene } from '@/lib/storyboard-doc';
import { mergeEdits } from '@/lib/storyboard-merge';
import { LEAVE_UNSAVED_QUESTION } from '../leave-storyboard';
import { StoryboardStudio } from '../StoryboardStudio';
import { DOC_ID, jsonResponse, savedIn } from './fake-api';
import { GET, PUT, app, withNotes } from './update-host';

/** The arrow back to the list while the last words are not on the server. */

// The autosave waits 800 ms before it saves.
configure({ asyncUtilTimeout: 5_000 });

const LATER = '2026-12-08T10:00:00.000Z';
const scene = (id: string, speech: string): StoryboardScene => ({ id: `scene-${id}`, title: `Title ${id}`, shows: '', speech });
type Server = 'works' | 'fails' | 'gone';

let confirm: ReturnType<typeof vi.fn<(question?: string) => boolean>>;
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  confirm = vi.fn<(question?: string) => boolean>(() => false);
  vi.stubGlobal('confirm', confirm);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Step 2 of a storyboard with two scenes, on a server that somebody else writes to as well. */
async function open() {
  let stored: StoryboardDoc = withNotes({ scenes: [scene('a', 'One.'), scene('b', 'Two.')] });
  let server: Server = 'works';
  const statuses: number[] = [];
  const answer = (init: RequestInit | undefined): Response => {
    if (server === 'gone') return jsonResponse({ error: 'No such storyboard.' }, 404);
    if (server === 'fails') return jsonResponse({ error: 'The storyboard could not be saved.' }, 500);
    const body = JSON.parse(String(init?.body)) as StoryboardSave;
    const { conflicts } = mergeEdits(body.base ?? {}, body, stored, 'mine', body.unsure);
    if (conflicts.length > 0) return jsonResponse({ error: 'Changed.', parts: conflicts }, 409);
    stored = { ...savedIn(stored, init), updatedAt: LATER };
    return jsonResponse({ doc: stored });
  };
  app(stored, {
    [GET]: () => jsonResponse({ doc: stored }),
    'GET /api/storyboards': () => jsonResponse({ storyboards: [] }),
    [PUT]: (init) => {
      const response = answer(init);
      statuses.push(response.status);
      return response;
    },
  });
  render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 2 }));
  const user = userEvent.setup();
  await screen.findByRole('navigation', { name: 'Scenes' });
  return {
    user,
    statuses,
    speeches: () => stored.scenes.map((one) => one.speech),
    /** Somebody else rewrites scene 2. */
    outside: () => void (stored = { ...stored, scenes: [stored.scenes[0]!, scene('b', 'Outside.')], updatedAt: LATER }),
    server: (next: Server) => void (server = next),
  };
}

const words = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'What is said' });
async function type(user: UserEvent, n: number): Promise<void> {
  await user.click(within(screen.getByRole('navigation', { name: 'Scenes' })).getByRole('button', { name: new RegExp(`Title ${'ab'[n - 1]}`) }));
  await user.type(words(), ' Mine.');
}
const back = (user: UserEvent) => user.click(screen.getByRole('button', { name: 'All storyboards' }));
const list = () => screen.findByText('No storyboards yet.');
const isListed = () => screen.queryByText('No storyboards yet.') !== null;

describe('back to the list of storyboards', () => {
  it('saves words typed just before, without a question', async () => {
    const { user, speeches, statuses } = await open();
    await type(user, 1);
    await back(user);
    await list();
    expect(speeches()).toEqual(['One. Mine.', 'Two.']);
    expect(statuses).toEqual([200]);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('leaves at once when everything is saved', async () => {
    const { user, statuses } = await open();
    await type(user, 1);
    await screen.findByText('Saved');
    await back(user);
    await list();
    expect(statuses).toEqual([200]);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('stays with the bar when the words just typed are in conflict; then asks, and leaves on yes', async () => {
    const { user, outside, speeches } = await open();
    await type(user, 1);
    await type(user, 2);
    outside();
    await back(user);
    expect((await screen.findByRole('alert')).textContent).toContain('Scene 2 was also changed outside this page.');
    expect(confirm).not.toHaveBeenCalled();
    expect(words().value).toBe('Two. Mine.');

    await back(user);
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(confirm).toHaveBeenLastCalledWith(LEAVE_UNSAVED_QUESTION);
    expect(isListed()).toBe(false);
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(words().value).toBe('Two. Mine.');

    confirm.mockReturnValue(true);
    await back(user);
    await list();
    expect(confirm).toHaveBeenCalledTimes(2);
    // Scene 1 is stored when the typing took longer than the autosave waits.
    expect(speeches()[1]).toBe('Outside.');
  }, 15_000);

  it('a double click asks once', async () => {
    const { user, outside } = await open();
    await type(user, 2);
    outside();
    await back(user);
    await screen.findByRole('alert');
    const arrow = screen.getByRole('button', { name: 'All storyboards' });
    // Both presses before the save has an answer.
    fireEvent.click(arrow);
    fireEvent.click(arrow);
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(confirm).toHaveBeenCalledTimes(1);
  }, 15_000);

  it('stays when the save fails, tries once more at the next press, and asks', async () => {
    const { user, server, statuses } = await open();
    server('fails');
    await type(user, 1);
    await back(user);
    await screen.findByText('Not saved: The storyboard could not be saved.');
    expect(isListed()).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
    await back(user);
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(isListed()).toBe(false);
    expect(statuses).toEqual([500, 500]);
  }, 15_000);

  it('saves and leaves without a question when the server is back', async () => {
    const { user, server, speeches } = await open();
    server('fails');
    await type(user, 1);
    await screen.findByText('Not saved: The storyboard could not be saved.');
    server('works');
    await back(user);
    await list();
    expect(confirm).not.toHaveBeenCalled();
    expect(speeches()[0]).toBe('One. Mine.');
  }, 15_000);

  it('asks about a refused name that the page has shown', async () => {
    const { user, statuses } = await open();
    await user.clear(screen.getByRole('textbox', { name: 'Storyboard name' }));
    await screen.findByText('Give the storyboard a name to save it.');
    confirm.mockReturnValue(true);
    await back(user);
    await list();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(statuses).toEqual([]);
  }, 15_000);

  it.each(['found by the arrow', 'said before', 'after a conflict'])('leaves a storyboard that is gone without a question: %s', async (when) => {
    const { user, server, outside } = await open();
    if (when === 'after a conflict') {
      await type(user, 2);
      outside();
      await screen.findByRole('alert');
    }
    server('gone');
    if (when !== 'after a conflict') await type(user, 1);
    if (when === 'said before') await screen.findByText(/^This storyboard no longer exists/);
    await back(user);
    await list();
    expect(confirm).not.toHaveBeenCalled();
  }, 15_000);
});
