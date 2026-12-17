import { mkdir, readFile, rename, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { marksFileSchema, type MarkChange, type MarksFile } from '@/lib/gallery-types';

/** The gallery folder; `GALLERY_ROOT` replaces it (tests). */
export const galleryRoot = (): string => process.env.GALLERY_ROOT ?? path.join(process.cwd(), 'gallery');

/** Where `marks.json` is copied before each write; `GALLERY_BACKUP_DIR` replaces it (tests). */
export const backupDir = (): string => process.env.GALLERY_BACKUP_DIR ?? path.join(process.cwd(), 'test-runs', 'gallery-marks');

const isMissing = (error: unknown): boolean => error instanceof Error && 'code' in error && error.code === 'ENOENT';

/** The marks file; none yet is an empty one. A file that is there but broken throws: it must not be replaced by an empty one. */
export async function readMarks(root: string = galleryRoot()): Promise<MarksFile> {
  let text: string;
  try {
    text = await readFile(path.join(root, 'marks.json'), 'utf8');
  } catch (error) {
    if (isMissing(error)) return { marks: [], best: {} };
    throw error;
  }
  return marksFileSchema.parse(JSON.parse(text));
}

/** The file with one change applied; the file given is not changed, and no other entry is touched. */
export function applyMarkChange(file: MarksFile, change: MarkChange, now: string): MarksFile {
  if ('best' in change) {
    const best = { ...file.best };
    if (change.best === null) delete best[change.patternId];
    else best[change.patternId] = change.best;
    return { marks: file.marks, best };
  }
  const isSame = (mark: { patternId: string; versionId: string }) => mark.patternId === change.patternId && mark.versionId === change.versionId;
  if (change.verdict === null) return { marks: file.marks.filter((mark) => !isSame(mark)), best: file.best };
  const next = { patternId: change.patternId, versionId: change.versionId, verdict: change.verdict, note: change.note, at: now };
  const index = file.marks.findIndex(isSame);
  const marks = index < 0 ? [...file.marks, next] : file.marks.map((mark, at) => (at === index ? next : mark));
  return { marks, best: file.best };
}

/** Copies the current file to a new one with the time in its name; never replaces a backup. */
async function backUp(source: string, dir: string, now: Date): Promise<void> {
  await mkdir(dir, { recursive: true });
  const stamp = now.toISOString().replace(/:/g, '-');
  try {
    await copyFile(source, path.join(dir, `marks-${stamp}.json`), 1 /* COPYFILE_EXCL */);
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
}

/** Backs up the current file, then replaces it as a whole (temp file and rename). */
export async function writeMarks(file: MarksFile, root: string = galleryRoot(), dir: string = backupDir()): Promise<void> {
  const valid = marksFileSchema.parse(file);
  const target = path.join(root, 'marks.json');
  await mkdir(root, { recursive: true });
  await backUp(target, dir, new Date());
  const draft = `${target}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(draft, `${JSON.stringify(valid, null, 2)}\n`, 'utf8');
  await rename(draft, target);
}

