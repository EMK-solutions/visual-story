import { access, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { STORYBOARD_ID } from '@/lib/storyboard-doc';
import { hasCode, jsonText, readText, removeFile, writeFileAtomic } from '../files';
import type { StoryStore } from './types';

/**
 * Storyboards as files: `apps/story/storyboards/<id>/storyboard.json` (the document) and, per version,
 * `<v>.answer.json`, `<v>.project.json` and `<v>.prompt.json`. Git-ignored. For development only.
 */
const DOC_FILE = 'storyboard.json';
/** The document in an older form (before variants, before the shared look), kept once, at its first change since. */
const oldDocFile = (schema: 1 | 2): string => `storyboard.schema${schema}.json`;

const rootDir = (): string => path.join(process.cwd(), 'storyboards');
export const folderOf = (id: string): string => path.join(rootDir(), id);

const readDocText = (id: string): Promise<string | null> => readText(path.join(folderOf(id), DOC_FILE));

/** Keeps the file in its older form beside the document; one that is there already stays. */
async function keepOldDoc(id: string, schema: 1 | 2): Promise<void> {
  const kept = path.join(folderOf(id), oldDocFile(schema));
  if ((await readText(kept)) !== null) return;
  const text = await readDocText(id);
  if (text !== null) await writeFileAtomic(kept, text);
}

async function idsOnDisk(): Promise<string[]> {
  try {
    return (await readdir(rootDir())).filter((entry) => STORYBOARD_ID.test(entry));
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return [];
    throw error;
  }
}

export const fileStore: StoryStore & { exists(id: string): Promise<boolean> } = {
  /** The document may be damaged: that is another matter. */
  async exists(id) {
    try {
      await access(path.join(folderOf(id), DOC_FILE));
      return true;
    } catch (error) {
      if (hasCode(error, 'ENOENT')) return false;
      throw error;
    }
  },

  async create(stored) {
    await mkdir(rootDir(), { recursive: true });
    try {
      await mkdir(folderOf(stored.id));
    } catch (error) {
      if (hasCode(error, 'EEXIST')) return false;
      throw error;
    }
    await writeFileAtomic(path.join(folderOf(stored.id), DOC_FILE), jsonText(stored));
    return true;
  },

  async read(id) {
    const text = await readDocText(id);
    return text === null ? null : { document: JSON.parse(text), revision: 0 };
  },

  async readTime(id) {
    const found = await fileStore.read(id);
    const { updatedAt } = (found?.document ?? {}) as { updatedAt?: unknown };
    return typeof updatedAt === 'string' ? updatedAt : null;
  },

  async readAll() {
    const found = await Promise.all(
      (await idsOnDisk()).map(async (id) => {
        const text = await readDocText(id).catch(() => null);
        if (text === null) return [];
        try {
          return [{ id, document: JSON.parse(text) as unknown }];
        } catch {
          return [];
        }
      }),
    );
    return found.flat();
  },

  async save(stored, { oldSchema }, added) {
    const folder = folderOf(stored.id);
    // The files come first, so a crash leaves at most a file that no document names.
    for (const { version, content } of added) {
      await writeFileAtomic(path.join(folder, version.answerFile), content.answer);
      if (version.projectFile !== null && content.project !== null) await writeFileAtomic(path.join(folder, version.projectFile), content.project);
      if (version.promptFile !== null && content.prompt !== null) await writeFileAtomic(path.join(folder, version.promptFile), content.prompt);
    }
    if (oldSchema !== null) await keepOldDoc(stored.id, oldSchema);
    await writeFileAtomic(path.join(folder, DOC_FILE), jsonText(stored));
  },

  async readVersion(id, { answerFile, projectFile, promptFile }) {
    const read = async (file: string | null): Promise<string | null> => (file === null ? null : readText(path.join(folderOf(id), file)));
    const [answer, project, prompt] = await Promise.all([read(answerFile), read(projectFile), read(promptFile)]);
    return { answer, project, prompt };
  },

  async removeVersions(id, versions) {
    const files = versions.flatMap(({ answerFile, projectFile, promptFile }) => [answerFile, projectFile, promptFile]).filter((file) => file !== null);
    await Promise.allSettled(files.map((file) => removeFile(path.join(folderOf(id), file))));
  },
};
