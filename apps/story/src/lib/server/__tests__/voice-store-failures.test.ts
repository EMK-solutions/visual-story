import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceRecord } from '@/lib/voice-record';
// Compiles story-core before the tests, as that can take longer than a hook may when every package is checked at once.
import '@visual-flow/story-core';

type Store = typeof import('../scripts-store');
type FileAction = 'readdir' | 'readFile' | 'writeFile' | 'rename' | 'rm';

const disk = vi.hoisted(() => ({
  /** Decides which file action fails, as it does for a file that another program holds. */
  isLocked: (_action: string, _from: string, _to?: string): boolean => false,
  /** Runs after a file was read. */
  afterRead: async (_file: string): Promise<void> => undefined,
}));

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  const guard = (action: FileAction, from: unknown, to?: unknown): void => {
    if (disk.isLocked(action, String(from), to === undefined ? undefined : String(to))) {
      throw Object.assign(new Error(`EBUSY: ${action}`), { code: 'EBUSY' });
    }
  };
  const guarded = {
    ...actual,
    readFile: async (...args: Parameters<typeof actual.readFile>) => {
      guard('readFile', args[0]);
      const content = await actual.readFile(...args);
      await disk.afterRead(String(args[0]));
      return content;
    },
    readdir: async (folder: string) => (guard('readdir', folder), actual.readdir(folder)),
    writeFile: async (...args: Parameters<typeof actual.writeFile>) => (guard('writeFile', args[0]), actual.writeFile(...args)),
    rename: async (...args: Parameters<typeof actual.rename>) => (guard('rename', args[0], args[1]), actual.rename(...args)),
    rm: async (...args: Parameters<typeof actual.rm>) => (guard('rm', args[0]), actual.rm(...args)),
  };
  return { ...guarded, default: guarded };
});

const record: VoiceRecord = {
  service: 'invented-service',
  lines: ['Hello'],
  transcript: { words: [{ text: 'Hello', startSeconds: 0, endSeconds: 0.4 }], durationSeconds: 1 },
};
const oldSound = new Uint8Array([1, 2, 3]);
const newSound = new Uint8Array([9, 9]);

let tmp = '';
let store: Store;
const isFile = (file: string | undefined, suffix: string): boolean => file !== undefined && path.basename(file) === `story${suffix}`;
const filesNow = () => readdirSync(path.join(tmp, 'scripts')).sort();

beforeAll(async () => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'voice-failures-'));
  vi.spyOn(process, 'cwd').mockReturnValue(tmp);
  vi.resetModules();
  store = await import('../scripts-store');
});
beforeEach(async () => {
  rmSync(path.join(tmp, 'scripts'), { recursive: true, force: true });
  await store.writeVoiceSound('story', oldSound, ['Hello']);
  await store.writeVoiceRecord('story', record);
});
afterEach(() => {
  disk.isLocked = () => false;
  disk.afterRead = async () => undefined;
});
afterAll(() => {
  vi.restoreAllMocks();
  rmSync(tmp, { recursive: true, force: true });
});

describe('a lab file that can not be read', () => {
  it('is not taken for a missing one', async () => {
    await store.writeScript('story', 'Hello.', 'narration');
    disk.isLocked = (action, from) => action === 'readFile' && isFile(from, '.narration.md');
    await expect(store.readScript('story', 'narration')).rejects.toThrow('EBUSY');
    expect(await store.readScript('nothing', 'spec')).toBeNull();
  });

  it('does not make the list empty; a folder that is not there does', async () => {
    disk.isLocked = (action) => action === 'readdir';
    await expect(store.listScripts('narration')).rejects.toThrow('EBUSY');
    disk.isLocked = () => false;
    rmSync(path.join(tmp, 'scripts'), { recursive: true, force: true });
    expect(await store.listScripts()).toEqual([]);
  });
});

describe('a voice file that another program holds', () => {
  it('is not taken for a missing recording', async () => {
    disk.isLocked = (action, from) => action === 'readFile' && isFile(from, '.voice.wav');
    await expect(store.readVoiceSound('story')).rejects.toThrow('EBUSY');
    expect(await store.readVoiceSound('nothing')).toBeNull();
  });

  it.each<[string, (action: string, from: string, to?: string) => boolean]>([
    ['the new sound cannot be written', (action, from) => action === 'writeFile' && from.endsWith('.wav')],
    ['the new lines cannot be written', (action, from) => action === 'writeFile' && from.endsWith('.json')],
    ['the old sound cannot be replaced', (action, _from, to) => action === 'rename' && isFile(to, '.voice.wav')],
    ['the old record cannot be moved', (action, from) => action === 'rename' && isFile(from, '.voice.json')],
  ])('keeps the old sound and its record when %s', async (_case, isLocked) => {
    disk.isLocked = isLocked;
    await expect(store.writeVoiceSound('story', newSound, ['New'])).rejects.toThrow('EBUSY');
    disk.isLocked = () => false;
    expect(await store.readVoiceSound('story')).toEqual(oldSound);
    expect(await store.readVoiceRecord('story')).toEqual(record);
    expect(filesNow()).toEqual(['story.voice.json', 'story.voice.wav']);
  });

  it('never leaves the old record beside the new sound', async () => {
    let isReplaced = false;
    disk.isLocked = (action, _from, to) => {
      if (action !== 'rename') return false;
      if (isFile(to, '.voice.wav')) isReplaced = true;
      return isReplaced && isFile(to, '.voice.json');
    };
    await expect(store.writeVoiceSound('story', newSound, ['New'])).rejects.toThrow('EBUSY');
    disk.isLocked = () => false;
    expect(await store.readVoiceSound('story')).toEqual(newSound);
    expect(await store.readVoiceRecord('story')).toBeNull();
    expect(filesNow()).toEqual(['story.voice.wav']);
  });

  it('saves the new sound when the files on the way cannot be removed', async () => {
    disk.isLocked = (action) => action === 'rm';
    await store.writeVoiceSound('story', newSound, ['New']);
    expect(await store.readVoiceSound('story')).toEqual(newSound);
    expect(await store.readVoiceLines('story')).toEqual(['New']);
  });

  it('keeps the old sound, and its record in a file of its own, when the record cannot come back', async () => {
    disk.isLocked = (action, _from, to) => action === 'rename' && (isFile(to, '.voice.wav') || isFile(to, '.voice.json'));
    await expect(store.writeVoiceSound('story', newSound, ['New'])).rejects.toThrow('EBUSY');
    disk.isLocked = () => false;
    expect(await store.readVoiceSound('story')).toEqual(oldSound);
    const [kept, ...others] = filesNow().filter((file) => file !== 'story.voice.wav');
    expect(others).toEqual([]);
    expect(kept).toMatch(/^story\..+\.before\.voice\.json$/);
    expect(JSON.parse(readFileSync(path.join(tmp, 'scripts', kept), 'utf8'))).toEqual(record);
  });

  it('tries again when a file is held for a moment only', async () => {
    let failures = 2;
    disk.isLocked = (action, _from, to) => action === 'rename' && isFile(to, '.voice.wav') && (failures -= 1) >= 0;
    await store.writeVoiceSound('story', newSound, ['New']);
    expect(await store.readVoiceSound('story')).toEqual(newSound);
  });

  describe('a sound that is cut after its transcription', () => {
    const cutRecord: VoiceRecord = { ...record, source: 'generated', voice: 'Sulafat', transcript: { ...record.transcript, durationSeconds: 0.7 } };
    const { lines, ...details } = cutRecord;
    const cut = () => store.replaceVoiceSound('story', oldSound, newSound, lines, details);

    it('is saved together with its transcript', async () => {
      expect(await cut()).toBe(true);
      expect(await store.readVoiceSound('story')).toEqual(newSound);
      expect(await store.readVoiceRecord('story')).toEqual(cutRecord);
    });

    it.each<[string, (action: string, from: string, to?: string) => boolean]>([
      ['the record cannot be written', (action, from) => action === 'writeFile' && from.endsWith('.json')],
      ['the sound cannot be put in place', (action, _from, to) => action === 'rename' && isFile(to, '.voice.wav')],
    ])('leaves the old sound with the old record when %s', async (_case, isLocked) => {
      disk.isLocked = isLocked;
      await expect(cut()).rejects.toThrow('EBUSY');
      disk.isLocked = () => false;
      expect(await store.readVoiceSound('story')).toEqual(oldSound);
      expect(await store.readVoiceRecord('story')).toEqual(record);
    });

    it('has no transcript rather than the old one when the record cannot be put in place', async () => {
      disk.isLocked = (action, _from, to) => action === 'rename' && isFile(to, '.voice.json');
      await expect(cut()).rejects.toThrow('EBUSY');
      disk.isLocked = () => false;
      expect(await store.readVoiceSound('story')).toEqual(newSound);
      expect(await store.readVoiceRecord('story')).toBeNull();
    });

    it('keeps its own transcript when other lines are saved at the same moment', async () => {
      let cutting: Promise<boolean> | null = null;
      disk.afterRead = async (file) => {
        if (cutting || !isFile(file, '.voice.json')) return;
        cutting = cut();
        await Promise.race([cutting, new Promise((resolve) => setTimeout(resolve, 100))]);
      };
      await store.updateVoiceLines('story', ['Hello!']);
      expect(cutting).not.toBeNull();
      await cutting;
      expect(await store.readVoiceSound('story')).toEqual(newSound);
      expect((await store.readVoiceRecord('story'))?.transcript).toEqual(cutRecord.transcript);
    });
  });

  it('never loses a recording that is saved between the check and the write of a generated voice', async () => {
    const recording = new Uint8Array([5, 5, 5]);
    let saving: Promise<void> | null = null;
    disk.afterRead = async (file) => {
      if (saving || !isFile(file, '.voice.wav')) return;
      saving = store.writeVoiceSound('story', recording, ['Own']);
      await Promise.race([saving, new Promise((resolve) => setTimeout(resolve, 100))]);
    };
    await store.replaceVoiceSound('story', oldSound, newSound, ['New'], { source: 'generated', voice: 'Sulafat' });
    expect(saving).not.toBeNull();
    await saving;
    expect(await store.readVoiceSound('story')).toEqual(recording);
    expect(await store.readVoiceOrigin('story')).toEqual({});
    expect(filesNow()).toEqual(['story.voice.json', 'story.voice.wav']);
  });

  it('deletes after a write that is under way, and goes on after one that failed', async () => {
    const writing = store.writeVoiceSound('story', newSound, ['New']);
    await store.deleteVoice('story');
    await writing;
    expect(filesNow()).toEqual([]);

    disk.isLocked = (action) => action === 'writeFile';
    await expect(store.writeVoiceSound('story', newSound, ['New'])).rejects.toThrow('EBUSY');
    disk.isLocked = () => false;
    await store.writeVoiceSound('story', newSound, ['New']);
    expect(await store.readVoiceSound('story')).toEqual(newSound);
  });

  it('leaves no other files after a sound was saved', async () => {
    await store.writeVoiceSound('story', newSound, ['New']);
    expect(await store.readVoiceLines('story')).toEqual(['New']);
    expect(filesNow()).toEqual(['story.voice.json', 'story.voice.wav']);
  });
});
