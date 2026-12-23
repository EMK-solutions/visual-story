// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { importScenes } from '../import-scenes';
import { ScriptImport } from '../ScriptImport';

let latest: StoryboardScene[] = [];
let notices: string[] = [];
function Harness({ initial }: { initial: StoryboardScene[] }) {
  const [scenes, setScenes] = useState(initial);
  latest = scenes;
  const [text, setText] = useState('');
  return createElement(ScriptImport, {
    scenes,
    text,
    onText: setText,
    update: (change: (current: StoryboardScene[]) => StoryboardScene[]) => setScenes((current) => (latest = change(current))),
    onImported: (next: string[]) => (notices = next),
  });
}
const show = async (initial: StoryboardScene[] = []) => {
  latest = initial;
  notices = [];
  const user = userEvent.setup();
  render(createElement(Harness, { initial }));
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

describe('Paste or open a script', () => {
  it('shows the format in the empty box', async () => {
    await show();
    expect(box().placeholder.split('\n')).toEqual(['# Title of a scene', '> what the picture shows', 'The words to say.']);
  });

  it('reads scene lines into scenes with titles and what they show', async () => {
    const user = await show();
    await paste(user, BOARD);
    await read(user);
    expect(latest).toHaveLength(2);
    expect(latest[0].title).toBe('October: planned against done');
    expect(latest[0].shows).toContain('A Kanban board');
    expect(latest[1].title).not.toBe('');
    expect(box().value).toBe('');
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

  it('keeps the layouts by position; a scene more than before has none', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const speaker = { kind: 'speaker' } as const;
    const user = await show([old('scene-a'), { ...old('scene-b'), staging: speaker }]);
    await paste(user, '# One\nWords.\n\n# Two\nMore words.\n\n# Three\nLast words.');
    await read(user);
    expect(latest.map(({ staging }) => staging)).toEqual([undefined, speaker, undefined]);
    expect(latest.map((item) => 'staging' in item)).toEqual([false, true, false]);
  });

  it('gives the scenes of another story no layout', () => {
    const current = [{ ...old('scene-a'), staging: { kind: 'speaker' } as const }];
    const answer = importScenes('# One\nWords.', current, { isConfirmed: true, isNewStory: true });
    expect(answer).toMatchObject({ kind: 'ok', scenes: [{ id: 'scene-a', title: 'One' }] });
    expect(answer.kind === 'ok' && 'staging' in (answer.scenes[0] ?? {})).toBe(false);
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

  it('says so when a file cannot be read', async () => {
    const user = await show();
    vi.spyOn(FileReader.prototype, 'readAsText').mockImplementation(function (this: FileReader) {
      this.onerror?.(new ProgressEvent('error') as ProgressEvent<FileReader>);
    });
    await user.upload(document.querySelector<HTMLInputElement>('input[type="file"]') as HTMLInputElement, new File(['x'], 'script.md', { type: 'text/markdown' }));
    expect((await screen.findByRole('alert')).textContent).toContain('This file could not be read.');
  });

  it('refuses a speech that is too long, and imports nothing', async () => {
    const user = await show();
    await paste(user, `# One\n${'a'.repeat(20_001)}`);
    await read(user);
    expect(screen.getByRole('alert').textContent).toContain('20001 characters of speech');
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
