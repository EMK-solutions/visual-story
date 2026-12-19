import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { galleryPatternSchema } from '@/lib/gallery-types';
import { EXAMPLE_ID, type StoryboardExample, type StoryboardExampleText } from '@/lib/storyboard-examples';

/** Examples for the Storyboard studio: the business use cases in `gallery/business`, read-only. */
const SCENES_FILE = 'words.scenes.md';

export const examplesRoot = (): string => path.join(process.cwd(), 'gallery', 'business');

const readText = async (file: string): Promise<string | null> => {
  try {
    return (await readFile(file, 'utf8')).replace(/\r\n/g, '\n');
  } catch {
    return null;
  }
};

interface Folder {
  example: StoryboardExample;
  /** The words file of the pattern. */
  wordsFile: string;
}

async function readFolder(root: string, id: string): Promise<Folder | null> {
  const folder = path.join(root, id);
  const raw = await readText(path.join(folder, 'pattern.json'));
  if (raw === null) return null;
  let pattern;
  try {
    pattern = galleryPatternSchema.safeParse(JSON.parse(raw));
  } catch {
    return null;
  }
  if (!pattern.success) return null;
  const wordsFile = path.join(folder, path.basename(pattern.data.words));
  if ((await readText(wordsFile)) === null) return null;
  const hasScenes = (await readText(path.join(folder, SCENES_FILE))) !== null;
  return { example: { id, title: pattern.data.title, hasScenes }, wordsFile };
}

async function folderNames(root: string): Promise<string[]> {
  try {
    const entries = await readdir(root, { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory() && EXAMPLE_ID.test(entry.name)).map((entry) => entry.name);
  } catch {
    return [];
  }
}

/** Those with scenes first, then by title. No root: none. */
export async function listExamples(root: string = examplesRoot()): Promise<StoryboardExample[]> {
  const folders = await Promise.all((await folderNames(root)).map((id) => readFolder(root, id)));
  return folders
    .flatMap((folder) => (folder ? [folder.example] : []))
    .sort((a, b) => Number(b.hasScenes) - Number(a.hasScenes) || a.title.localeCompare(b.title));
}

/** Null when the id is not an example id or names no listed folder. */
export async function readExample(id: string, root: string = examplesRoot()): Promise<StoryboardExampleText | null> {
  if (!EXAMPLE_ID.test(id) || !(await folderNames(root)).includes(id)) return null;
  const folder = await readFolder(root, id);
  if (!folder) return null;
  const text = (await readText(path.join(root, id, SCENES_FILE))) ?? (await readText(folder.wordsFile));
  return text === null ? null : { ...folder.example, text };
}
