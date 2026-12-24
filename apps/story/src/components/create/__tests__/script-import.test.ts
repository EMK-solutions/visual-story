// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { confirmReplace, importScenes } from '../import-scenes';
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

  it('knows a scene line behind a no-break space or a byte order mark', async () => {
    const user = await show();
    await paste(user, '\uFEFF# Fruit\nWe buy fruit.\n\u00a0# Bread\n\u00a0> a loaf\nWe bake bread.');
    await read(user);
    expect(latest.map(({ title, shows, speech }) => ({ title, shows, speech }))).toEqual([
      { title: 'Fruit', shows: '', speech: 'We buy fruit.' },
      { title: 'Bread', shows: 'a loaf', speech: 'We bake bread.' },
    ]);
  });

  it('asks before replacing, keeps the ids of as many scenes by position, and cancel changes nothing', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const user = await show([old('scene-a'), old('scene-b')]);
    await paste(user, BOARD);
    await read(user);
    expect(confirm).toHaveBeenCalledWith('This replaces the 2 scenes. A scene stays the same scene, with its layouts, when its words or its title are the same as before. If the number of scenes is the same too, the other scenes go by their place.');
    expect(latest.map((item) => item.title)).toEqual(['Old', 'Old']);
    await read(user);
    expect(latest.map((item) => item.id)).toEqual(['scene-a', 'scene-b']);
    expect(latest[0].title).toBe('October: planned against done');
  });

  describe('the layouts of the scenes', () => {
    const SPEAKER = { kind: 'speaker' } as const;
    const LEFT = { kind: 'beside', side: 'left' } as const;
    const CURRENT: StoryboardScene[] = [
      { id: 'scene-a', title: 'One', shows: '', speech: 'First words.', staging: LEFT },
      { id: 'scene-b', title: 'Two', shows: '', speech: 'Second words.', staging: SPEAKER },
      { id: 'scene-c', title: 'Three', shows: '', speech: 'Third words.' },
    ];
    const layoutsOf = (text: string, current = CURRENT) => {
      const answer = importScenes(text, current, { isConfirmed: true });
      if (answer.kind !== 'ok') throw new Error(answer.kind);
      return answer.scenes.map((scene) => ('staging' in scene ? scene.staging : 'none'));
    };
    const script = (...scenes: Array<[title: string, words: string]>) => scenes.map(([title, words]) => `# ${title}\n${words}`).join('\n\n');

    it('go with their words when a scene is added at the top, taken out or moved', () => {
      expect(layoutsOf(script(['Welcome', 'Good morning.'], ['One', 'First words.'], ['Two', 'Second words.'], ['Three', 'Third words.']))).toEqual(['none', LEFT, SPEAKER, 'none']);
      expect(layoutsOf(script(['Two', 'Second words.'], ['Three', 'Third words.']))).toEqual([SPEAKER, 'none']);
      expect(layoutsOf(script(['Three', 'Third words.'], ['New title', 'Second words.'], ['One', 'First words.']))).toEqual(['none', SPEAKER, LEFT]);
    });

    it('go with the title when the words are others, but not with a title made for a scene without one', () => {
      expect(layoutsOf(script(['Welcome', 'Good morning.'], ['Two', 'Quite other words.']))).toEqual(['none', SPEAKER]);
      const numbered = CURRENT.map((scene, index) => ({ ...scene, title: `Scene ${index + 1}` }));
      expect(layoutsOf(script(['Scene 1', 'Good morning.'], ['Scene 2', 'First words.']), numbered)).toEqual(['none', LEFT]);
    });

    it('stay in their place for a scene with other words and title, only when there are as many scenes as before', () => {
      expect(layoutsOf(script(['One', 'First words.'], ['Changed', 'Quite other words.'], ['Three', 'Third words.']))).toEqual([LEFT, SPEAKER, 'none']);
      expect(layoutsOf(script(['One', 'First words.'], ['Changed', 'Quite other words.']))).toEqual([LEFT, 'none']);
      // The place of the scene that moved up is not given twice.
      expect(layoutsOf(script(['Two', 'Second words.'], ['Changed', 'Quite other words.'], ['Three', 'Third words.']))).toEqual([SPEAKER, 'none', 'none']);
    });

    it('take the ids along, which the layouts of other variants hang on', () => {
      const answer = importScenes(script(['Welcome', 'Good morning.'], ['Two', 'Second words.'], ['One', 'First words.'], ['Three', 'Third words.']), CURRENT, { isConfirmed: true });
      const ids = answer.kind === 'ok' ? answer.scenes.map(({ id }) => id) : [];
      expect(ids.slice(1)).toEqual(['scene-b', 'scene-a', 'scene-c']);
      expect(CURRENT.map(({ id }) => id)).not.toContain(ids[0]);
    });

    it('are given once to scenes with the same words, first to the one with the same title', () => {
      const twice = CURRENT.map((scene) => ({ ...scene, speech: 'The same words.' }));
      expect(layoutsOf(script(['New', 'The same words.'], ['Two', 'The same words.']), twice)).toEqual([LEFT, SPEAKER]);
    });

    it('are named before scenes are replaced', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
      const user = await show(CURRENT);
      await paste(user, BOARD);
      await read(user);
      expect(confirm).toHaveBeenLastCalledWith(
        'This replaces the 3 scenes. A scene stays the same scene, with its layouts, when its words or its title are the same as before. If the number of scenes is the same too, the other scenes go by their place.',
      );
      expect(latest).toEqual(CURRENT);
      confirmReplace(CURRENT, { isNewStory: true });
      expect(confirm).toHaveBeenLastCalledWith('This replaces the 3 scenes. The new scenes have no layouts of their own.');
    });
  });

  it('gives the scenes of another story new ids and no layout', () => {
    const current = [{ ...old('scene-a'), staging: { kind: 'speaker' } as const }];
    const answer = importScenes('# One\nWords.', current, { isConfirmed: true, isNewStory: true });
    expect(answer).toMatchObject({ kind: 'ok', scenes: [{ title: 'One' }] });
    expect(answer.kind === 'ok' && answer.scenes[0]?.id).not.toBe('scene-a');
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
