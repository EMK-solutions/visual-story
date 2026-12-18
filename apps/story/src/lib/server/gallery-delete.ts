import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { MarksFile } from '@/lib/gallery-types';
import { findPatterns } from './gallery';
import { backupDir, galleryRoot, readMarks, writeMarks } from './gallery-marks';

/** Where a deleted version is kept, so it can be put back by hand; `GALLERY_DELETED_DIR` replaces it (tests). */
export const deletedDir = (): string => process.env.GALLERY_DELETED_DIR ?? path.join(process.cwd(), 'test-runs', 'gallery-deleted');

export type DeleteResult = { ok: true; marks: MarksFile; keptIn: string } | { ok: false; status: 404 | 409; error: string };

/** The marks without those of one version, and without it as the best of its pattern. */
export function marksWithout(file: MarksFile, patternId: string, versionId: string): MarksFile {
  const best = { ...file.best };
  if (best[patternId] === versionId) delete best[patternId];
  return { marks: file.marks.filter((mark) => !(mark.patternId === patternId && mark.versionId === versionId)), best };
}

/**
 * Takes one version out of the gallery: out of its `pattern.json`, out of the marks, and its project
 * file (with its input and prompt records) moved to `<deleted>/<time>/<group>/<pattern>/` beside `version.json` (its entry as it was).
 * The last version of a pattern stays: a pattern must have one.
 */
export async function deleteVersion(patternId: string, versionId: string, root: string = galleryRoot(), now: Date = new Date()): Promise<DeleteResult> {
  const entry = (await findPatterns(root)).entries.find((candidate) => candidate.pattern.id === patternId);
  const version = entry?.pattern.versions.find((candidate) => candidate.id === versionId);
  if (!entry || !version) return { ok: false, status: 404, error: 'No such pattern or version' };
  if (entry.pattern.versions.length === 1) return { ok: false, status: 409, error: 'This is the only version of the pattern: a pattern keeps at least one.' };
  const keptIn = path.join(deletedDir(), now.toISOString().replace(/:/g, '-'), path.relative(root, entry.dir));
  await mkdir(keptIn, { recursive: true });
  await writeFile(path.join(keptIn, 'version.json'), `${JSON.stringify(version, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  for (const name of [version.file, version.input, version.prompt]) {
    if (name) await rename(path.join(entry.dir, name), path.join(keptIn, name));
  }
  const patternFile = path.join(entry.dir, 'pattern.json');
  const written = JSON.parse(await readFile(patternFile, 'utf8')) as { versions: Array<{ id: string }> };
  const next = { ...written, versions: written.versions.filter((candidate) => candidate.id !== versionId) };
  await writeFile(patternFile, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  const marks = marksWithout(await readMarks(root), patternId, versionId);
  await writeMarks(marks, root, backupDir());
  return { ok: true, marks, keptIn };
}
