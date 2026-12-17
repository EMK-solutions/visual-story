import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { frameMarksFileSchema, type FrameMarkChange, type FrameMarksFile } from '@/lib/key-frame-types';
import { backupDir, galleryRoot } from './gallery-marks';

/** The author's marks on key frames: `gallery/frame-marks.json`, backed up before each write like `marks.json`. */

const FILE = 'frame-marks.json';
const isMissing = (error: unknown): boolean => error instanceof Error && 'code' in error && error.code === 'ENOENT';

/** The marks file; none yet is an empty one. A broken file throws: it must not be replaced by an empty one. */
export async function readFrameMarks(root: string = galleryRoot()): Promise<FrameMarksFile> {
  let text: string;
  try {
    text = await readFile(path.join(root, FILE), 'utf8');
  } catch (error) {
    if (isMissing(error)) return { marks: [] };
    throw error;
  }
  return frameMarksFileSchema.parse(JSON.parse(text));
}

/** The file with one change: a mark set, replaced or taken away. No other mark is touched. */
export function applyFrameMarkChange(file: FrameMarksFile, change: FrameMarkChange, now: string): FrameMarksFile {
  const isSame = (mark: { sourceKey: string; snapshotId: string }) => mark.sourceKey === change.sourceKey && mark.snapshotId === change.snapshotId;
  if (change.verdict === null) return { marks: file.marks.filter((mark) => !isSame(mark)) };
  const next = { sourceKey: change.sourceKey, snapshotId: change.snapshotId, hash: change.hash, verdict: change.verdict, note: change.note, at: now };
  const index = file.marks.findIndex(isSame);
  return { marks: index < 0 ? [...file.marks, next] : file.marks.map((mark, at) => (at === index ? next : mark)) };
}

/** Backs up the current file under a new name, then replaces it as a whole. */
export async function writeFrameMarks(file: FrameMarksFile, root: string = galleryRoot(), dir: string = backupDir()): Promise<void> {
  const valid = frameMarksFileSchema.parse(file);
  const target = path.join(root, FILE);
  await mkdir(dir, { recursive: true });
  try {
    await copyFile(target, path.join(dir, `frame-marks-${new Date().toISOString().replace(/:/g, '-')}.json`), 1 /* COPYFILE_EXCL */);
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
  const draft = `${target}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(draft, `${JSON.stringify(valid, null, 2)}\n`, 'utf8');
  await rename(draft, target);
}
