// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { ScriptImport } from '../ScriptImport';

let latest: StoryboardScene[] = [];
let notices: string[] = [];
function Harness({ initial }: { initial: StoryboardScene[] }) {
  const [scenes, setScenes] = useState(initial);
  latest = scenes;
  return createElement(ScriptImport, {
    scenes,
    update: (change: (current: StoryboardScene[]) => StoryboardScene[]) => setScenes((current) => (latest = change(current))),
    onNotices: (next: string[]) => (notices = next),
  });
}
const show = async (initial: StoryboardScene[] = []) => {
  latest = initial;
  notices = [];
  const user = userEvent.setup();
  render(createElement(Harness, { initial }));
  await user.click(screen.getByRole('button', { name: 'Paste a whole script' }));
  return user;
};
const box = () => screen.getByLabelText<HTMLTextAreaElement>('Script text');
const paste = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
  await user.click(box());
  await user.paste(text);
};
const read = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Read into scenes' }));
const BOARD = readFileSync(path.join(process.cwd(), 'gallery', 'business', 'monthly-planning-board', 'words.scenes.md'), 'utf8');
const old = (id: string): StoryboardScene => ({ id, title: 'Old', shows: '', speech: 'Old words.' });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Paste a whole script', () => {
  it('reads scene lines into scenes with titles and what they show', async () => {
    const user = await show();
    await paste(user, BOARD);
    await read(user);
    expect(latest).toHaveLength(2);
    expect(latest[0].title).toBe('October: planned against done');
    expect(latest[0].shows).toContain('A Kanban board');
    expect(latest[1].title).not.toBe('');
  });

  it('asks before replacing, keeps ids by position, and cancel changes nothing', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const user = await show([old('scene-a'), old('scene-b')]);
    await paste(user, BOARD);
    await read(user);
    expect(confirm).toHaveBeenCalledWith('This replaces the 2 scenes. Scene ids are kept by position.');
    expect(latest.map((item) => item.title)).toEqual(['Old', 'Old']);
    await read(user);
    expect(latest.map((item) => item.id)).toEqual(['scene-a', 'scene-b']);
    expect(latest[0].title).toBe('October: planned against done');
  });

  it('turns a narration without headings into one scene', async () => {
    const user = await show();
    await paste(user, 'Just words. And more words.');
    await read(user);
    expect(latest).toHaveLength(1);
    expect(latest[0].title).toBe('Scene 1');
  });

  it('asks for a script when the box is blank', async () => {
    const user = await show();
    await read(user);
    expect(screen.getByRole('alert').textContent).toContain('Paste a script first.');
    expect(latest).toEqual([]);
  });

  it('refuses 41 scenes, imports nothing and keeps the text', async () => {
    const user = await show();
    const script = Array.from({ length: 41 }, (_, index) => `# Scene ${index + 1}\nWords.`).join('\n\n');
    await paste(user, script);
    await read(user);
    expect(screen.getByRole('alert').textContent).toContain('41');
    expect(latest).toEqual([]);
    expect(box().value).toBe(script);
  });

  it('imports a 250-character heading with a notice', async () => {
    const user = await show();
    await paste(user, `# ${'t'.repeat(250)}\nWords.`);
    await read(user);
    expect(latest[0].title).toHaveLength(200);
    expect(notices).toEqual(['The title of scene 1 was shortened to 200 characters.']);
  });

  it('opens a small file into the box without importing', async () => {
    const user = await show();
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    await user.upload(input as HTMLInputElement, new File(['# One\r\nHello.'], 'script.md', { type: 'text/markdown' }));
    await waitFor(() => expect(box().value).toBe('# One\nHello.'));
    expect(latest).toEqual([]);
  });

  it('refuses a file of 200 001 bytes', async () => {
    const user = await show();
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    await user.upload(input as HTMLInputElement, new File(['x'.repeat(200_001)], 'big.md', { type: 'text/markdown' }));
    expect(screen.getByRole('alert').textContent).toContain('This file is too large for a script.');
    expect(box().value).toBe('');
  });
});
