import { mkdir, readFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { hasCode, jsonText, readText, writeFileAtomic } from '../files';
import { fileStore, folderOf } from './file-store';
import type { VoiceStore } from './voice-types';

/** A voice as files, in `apps/story/storyboards/<id>/voice/`: `voice.json` and, per recording, `<r>.wav` and `<r>.words.json`. */
const VOICE_FOLDER = 'voice';
const DOC_FILE = 'voice.json';

export const voiceFolderOf = (id: string): string => path.join(folderOf(id), VOICE_FOLDER);

/** Null: a file that is damaged counts as none. */
function parsedOrNull(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Null when there is no such storyboard. */
export async function fileVoiceStore(id: string): Promise<VoiceStore | null> {
  if ((await fileStore.exists(id)) === false) return null;
  const folder = voiceFolderOf(id);
  const write = async (name: string, data: string | Uint8Array): Promise<void> => {
    await mkdir(folder, { recursive: true });
    await writeFileAtomic(path.join(folder, name), data);
  };
  return {
    async read() {
      const text = await readText(path.join(folder, DOC_FILE));
      return text === null ? null : { document: JSON.parse(text), revision: 0 };
    },
    save: (document) => write(DOC_FILE, jsonText(document)),
    async readWords(recordingIds) {
      const texts = await Promise.all(recordingIds.map(async (one) => [one, await readText(path.join(folder, `${one}.words.json`))] as const));
      return new Map(texts.flatMap(([one, text]) => (text === null ? [] : [[one, parsedOrNull(text)] as const])));
    },
    saveWords: (recordingId, words) => write(`${recordingId}.words.json`, jsonText(words)),
    async readSound(recordingId) {
      try {
        return new Uint8Array(await readFile(path.join(folder, `${recordingId}.wav`)));
      } catch (error) {
        if (hasCode(error, 'ENOENT')) return null;
        throw error;
      }
    },
    async saveSound(recordingId, sound) {
      await write(`${recordingId}.wav`, sound);
      return true;
    },
    /** Everything named `<id>.…`, also what a crash left there. */
    async remove(recordingIds) {
      if (recordingIds.length === 0) return;
      const files = await readdir(folder).catch((): string[] => []);
      const names = files.filter((name) => recordingIds.some((one) => name.startsWith(`${one}.`)));
      await Promise.all(names.map((name) => rm(path.join(folder, name), { force: true }).catch(() => undefined)));
    },
  };
}
