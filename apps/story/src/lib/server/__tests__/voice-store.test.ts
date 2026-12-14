import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { VoiceRecord } from '@/lib/voice-record';
// Compiles story-core before the tests, as that can take longer than a hook may when every package is checked at once.
import '@visual-flow/story-core';

type Store = typeof import('../scripts-store');

const record: VoiceRecord = {
  service: 'invented-service',
  lines: ['Hello there', ''],
  transcript: {
    words: [
      { text: 'Hello', startSeconds: 0, endSeconds: 0.4 },
      { text: 'there', startSeconds: 0.5, endSeconds: 0.9 },
    ],
    durationSeconds: 1,
  },
};
const sound = new Uint8Array([1, 2, 3, 4, 250]);
const BAD_NAMES = ['../x', 'a/b', 'a.b', 'A', ''];

let tmp = '';
let store: Store;

beforeAll(async () => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'voice-store-'));
  vi.spyOn(process, 'cwd').mockReturnValue(tmp);
  vi.resetModules();
  store = await import('../scripts-store');
});

afterAll(() => {
  vi.restoreAllMocks();
  rmSync(tmp, { recursive: true, force: true });
});

describe('voice files beside the script', () => {
  it('writes and reads the sound and the record', async () => {
    await store.writeVoiceSound('story-a', sound, ['Hello there', '']);
    await store.writeVoiceRecord('story-a', record);
    expect(await store.readVoiceSound('story-a')).toEqual(sound);
    expect(await store.readVoiceRecord('story-a')).toEqual(record);
  });

  it('removes the old record when a new sound is written', async () => {
    await store.writeVoiceSound('story-b', sound, ['Hello there', '']);
    await store.writeVoiceRecord('story-b', record);
    await store.writeVoiceSound('story-b', new Uint8Array([9, 9]), ['New line']);
    expect(await store.readVoiceRecord('story-b')).toBeNull();
    expect(await store.readVoiceLines('story-b')).toEqual(['New line']);
    expect(await store.readVoiceSound('story-b')).toEqual(new Uint8Array([9, 9]));
  });

  it('keeps the lines that were read, before and after the transcription', async () => {
    await store.writeVoiceSound('story-e', sound, ['Hello there', '']);
    expect(await store.readVoiceRecord('story-e')).toBeNull();
    expect(await store.readVoiceLines('story-e')).toEqual(['Hello there', '']);
    await store.writeVoiceRecord('story-e', record);
    expect(await store.readVoiceLines('story-e')).toEqual(record.lines);
    expect(await store.readVoiceLines('nothing')).toBeNull();
  });

  it('gives null for a missing file, a broken JSON and a record of the wrong shape', async () => {
    expect(await store.readVoiceSound('nothing')).toBeNull();
    expect(await store.readVoiceRecord('nothing')).toBeNull();
    const { writeFile } = await import('node:fs/promises');
    await writeFile(path.join(tmp, 'scripts', 'broken.voice.json'), '{ not json', 'utf8');
    await writeFile(path.join(tmp, 'scripts', 'shape.voice.json'), JSON.stringify({ service: 'x', lines: 'no' }), 'utf8');
    expect(await store.readVoiceRecord('broken')).toBeNull();
    expect(await store.readVoiceRecord('shape')).toBeNull();
  });

  it('changes the lines of a record and nothing else', async () => {
    const file = path.join(tmp, 'scripts', 'story-f.voice.json');
    await store.writeVoiceSound('story-f', sound, record.lines);
    // Also what this version does not know about stays.
    writeFileSync(file, JSON.stringify({ ...record, note: 'kept' }), 'utf8');
    expect(await store.updateVoiceLines('story-f', ['Hello world', 'New'])).toEqual({ ...record, lines: ['Hello world', 'New'] });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ ...record, note: 'kept', lines: ['Hello world', 'New'] });
    expect(await store.readVoiceSound('story-f')).toEqual(sound);
    expect(readdirSync(path.join(tmp, 'scripts')).filter((name) => name.startsWith('story-f')).sort()).toEqual(['story-f.voice.json', 'story-f.voice.wav']);
  });

  it('changes no lines before there is a transcript', async () => {
    await store.writeVoiceSound('story-g', sound, ['As read']);
    expect(await store.updateVoiceLines('story-g', ['Other'])).toBeNull();
    expect(await store.readVoiceLines('story-g')).toEqual(['As read']);
    expect(await store.updateVoiceLines('nothing', ['Other'])).toBeNull();
    expect(await store.updateVoiceLines('../x', ['Other'])).toBeNull();
    expect(readdirSync(path.join(tmp, 'scripts')).some((name) => name.startsWith('nothing'))).toBe(false);
  });

  it('deletes both files, and works when there is nothing', async () => {
    await store.writeVoiceSound('story-c', sound, ['Hello there', '']);
    await store.writeVoiceRecord('story-c', record);
    await store.deleteVoice('story-c');
    expect(await store.readVoiceSound('story-c')).toBeNull();
    expect(await store.readVoiceRecord('story-c')).toBeNull();
    await expect(store.deleteVoice('story-c')).resolves.toBeUndefined();
  });

  it.each(BAD_NAMES)('refuses the name %j in all functions', async (name) => {
    expect(await store.readVoiceSound(name)).toBeNull();
    expect(await store.readVoiceRecord(name)).toBeNull();
    expect(await store.readVoiceLines(name)).toBeNull();
    await expect(store.writeVoiceSound(name, sound, ['Hello there', ''])).rejects.toThrow('Invalid script name');
    await expect(store.writeVoiceRecord(name, record)).rejects.toThrow('Invalid script name');
    await expect(store.deleteVoice(name)).rejects.toThrow('Invalid script name');
  });

  it('does not list voice files as scripts or as any lab file kind', async () => {
    await store.writeVoiceSound('story-d', sound, ['Hello there', '']);
    await store.writeVoiceRecord('story-d', record);
    await store.writeScript('story-d', '{}');
    for (const kind of store.LAB_FILE_KINDS) expect(await store.listScripts(kind)).not.toContain('story-d.voice');
    expect(await store.listScripts()).toEqual(['story-d']);
    expect(readdirSync(path.join(tmp, 'scripts'))).toContain('story-d.voice.wav');
  });
  it.each<[string, Uint8Array | null, Uint8Array | null]>([
    ['replaced', sound, new Uint8Array([7])],
    ['deleted', sound, null],
    ['added', null, sound],
  ])('replaces no sound that was %s meanwhile', async (_case, before, now) => {
    await store.deleteVoice('story-m');
    if (now) await store.writeVoiceSound('story-m', now, ['Own']);
    expect(await store.replaceVoiceSound('story-m', before, new Uint8Array([9]), ['New'])).toBe(false);
    expect(await store.readVoiceSound('story-m')).toEqual(now);
  });

  it('replaces the sound that is still the same, or still missing', async () => {
    expect(await store.replaceVoiceSound('story-n', null, sound, ['One'])).toBe(true);
    expect(await store.replaceVoiceSound('story-n', sound, new Uint8Array([9]), ['Two'])).toBe(true);
    expect(await store.readVoiceSound('story-n')).toEqual(new Uint8Array([9]));
    expect(await store.readVoiceLines('story-n')).toEqual(['Two']);
  });

  describe('who speaks', () => {
    const generated = { source: 'generated', voice: 'Sulafat' } as const;

    it('keeps the origin before and after the words', async () => {
      await store.writeVoiceSound('story-h', sound, ['Hello there'], generated);
      expect(await store.readVoiceOrigin('story-h')).toEqual(generated);
      expect(await store.readVoiceLines('story-h')).toEqual(['Hello there']);
      await store.writeVoiceRecord('story-h', { ...record, ...generated });
      expect(await store.readVoiceOrigin('story-h')).toEqual(generated);
      expect(await store.readVoiceRecord('story-h')).toEqual({ ...record, ...generated });
    });

    it('reads a file from before the origin as a valid record with origin {}', async () => {
      await store.writeVoiceSound('story-i', sound, record.lines);
      await store.writeVoiceRecord('story-i', record);
      expect(await store.readVoiceRecord('story-i')).toEqual(record);
      expect(await store.readVoiceOrigin('story-i')).toEqual({});
      expect(await store.readVoiceOrigin('nothing')).toEqual({});
    });

    it('removes the origin with a new recording', async () => {
      await store.writeVoiceSound('story-j', sound, ['Hello there'], generated);
      await store.writeVoiceSound('story-j', sound, ['Hello there']);
      expect(await store.readVoiceOrigin('story-j')).toEqual({});
    });

    it('keeps the origin when the lines change', async () => {
      await store.writeVoiceSound('story-k', sound, ['Hello there'], generated);
      await store.writeVoiceRecord('story-k', { ...record, ...generated });
      await store.updateVoiceLines('story-k', ['Hello world']);
      expect(await store.readVoiceOrigin('story-k')).toEqual(generated);
    });
  });

  it('keeps a narration apart from voices and scripts', async () => {
    await store.writeScript('story-l', 'The first line.\nThe second line.', 'narration');
    expect(await store.listScripts('narration')).toContain('story-l');
    expect(await store.readScript('story-l', 'narration')).toBe('The first line.\nThe second line.\n');
    expect(await store.listScripts('script')).not.toContain('story-l');
    expect(await store.readVoiceSound('story-l')).toBeNull();
    expect(await store.readVoiceRecord('story-l')).toBeNull();
    expect(readdirSync(path.join(tmp, 'scripts'))).toContain('story-l.narration.md');
  });
});
