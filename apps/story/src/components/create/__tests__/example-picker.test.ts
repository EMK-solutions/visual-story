// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { ExamplePicker } from '../ExamplePicker';
import { fakeApi, jsonResponse } from './fake-api';

const BOARD = readFileSync(path.join(process.cwd(), 'gallery', 'business', 'monthly-planning-board', 'words.scenes.md'), 'utf8');
const examples = [
  { id: 'monthly-planning-board', title: 'Monthly review and planning board', hasScenes: true },
  { id: 'budget-vs-actual', title: 'Budget against actual', hasScenes: false },
];
const api = () =>
  fakeApi({
    'GET /api/storyboard-examples': () => jsonResponse({ examples }),
    'GET /api/storyboard-examples/monthly-planning-board': () => jsonResponse({ example: { ...examples[0], text: BOARD } }),
    'GET /api/storyboard-examples/budget-vs-actual': () => jsonResponse({ example: { ...examples[1], text: 'Budget words. More budget words.' } }),
  });

let latest: StoryboardScene[] = [];
let renamed: string[] = [];
function Harness({ initial, name }: { initial: StoryboardScene[]; name: string }) {
  const [scenes, setScenes] = useState(initial);
  latest = scenes;
  return createElement(ExamplePicker, {
    scenes,
    name,
    rename: (next: string) => renamed.push(next),
    update: (change: (current: StoryboardScene[]) => StoryboardScene[]) => setScenes((current) => (latest = change(current))),
    onNotices: () => undefined,
  });
}
const open = async (name = 'Untitled storyboard', initial: StoryboardScene[] = []) => {
  latest = initial;
  renamed = [];
  const user = userEvent.setup();
  render(createElement(Harness, { initial, name }));
  await user.click(screen.getByRole('button', { name: 'Start from an example' }));
  await screen.findByRole('combobox', { name: 'Example' });
  return user;
};
const use = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Use this example' }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Start from an example', () => {
  it('lists the examples, marking the one with scenes', async () => {
    api();
    await open();
    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['Monthly review and planning board (with scenes)', 'Budget against actual']);
  });

  it('uses the planning board: two scenes, and renames an untitled storyboard', async () => {
    api();
    const user = await open();
    await use(user);
    await waitFor(() => expect(latest).toHaveLength(2));
    expect(renamed).toEqual(['Monthly review and planning board']);
  });

  it('keeps the name of a storyboard that has one', async () => {
    api();
    const user = await open('Q3 review');
    await use(user);
    await waitFor(() => expect(latest).toHaveLength(2));
    expect(renamed).toEqual([]);
  });

  it('opens a narration as one scene', async () => {
    api();
    const user = await open();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Example' }), 'budget-vs-actual');
    await use(user);
    await waitFor(() => expect(latest).toHaveLength(1));
    expect(latest[0].title).toBe('Scene 1');
  });

  it('asks first when scenes exist', async () => {
    api();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const user = await open('Q3', [{ id: 'scene-a', title: 'Old', shows: '', speech: 'Old words.' }]);
    await use(user);
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(latest.map((scene) => scene.title)).toEqual(['Old']);
  });

  it('shows the error of a failing route', async () => {
    fakeApi({ 'GET /api/storyboard-examples': () => jsonResponse({ error: 'The examples could not be read.' }, 500) });
    const user = userEvent.setup();
    render(createElement(Harness, { initial: [], name: 'Q3' }));
    await user.click(screen.getByRole('button', { name: 'Start from an example' }));
    expect((await screen.findByRole('alert')).textContent).toContain('The examples could not be read.');
  });
});
