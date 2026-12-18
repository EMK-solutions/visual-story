import type { GalleryList, GalleryVersionAnswer, MarkChange, MarksFile } from '@/lib/gallery-types';
import type { PromptRecord } from '@/lib/generation-input';

/** Browser calls to the gallery routes. Each throws a `GalleryApiError` with the route's plain `error` text. */
export class GalleryApiError extends Error {
  readonly issues: string[];

  constructor(message: string, issues: string[] = []) {
    super(message);
    this.name = 'GalleryApiError';
    this.issues = issues;
  }
}

async function read<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => ({}))) as T & { error?: string; issues?: string[] };
  if (!response.ok) throw new GalleryApiError(data.error ?? `Request failed (${response.status})`, Array.isArray(data.issues) ? data.issues : []);
  return data;
}

export async function fetchGallery(): Promise<GalleryList & { problems?: string[] }> {
  return read(await fetch('/api/gallery', { cache: 'no-store' }));
}

export async function fetchVersion(patternId: string, versionId: string): Promise<GalleryVersionAnswer> {
  const query = new URLSearchParams({ pattern: patternId, version: versionId });
  return read(await fetch(`/api/gallery/version?${query.toString()}`, { cache: 'no-store' }));
}

/** The prompt a version's model read, kept beside the version. */
export async function fetchPrompt(patternId: string, versionId: string): Promise<PromptRecord> {
  const query = new URLSearchParams({ pattern: patternId, version: versionId });
  return read(await fetch(`/api/gallery/prompt?${query.toString()}`, { cache: 'no-store' }));
}

/** Takes a version out of the gallery (its file is kept in `test-runs/gallery-deleted/`); answers the marks without it. */
export async function deleteGalleryVersion(patternId: string, versionId: string): Promise<MarksFile> {
  const query = new URLSearchParams({ pattern: patternId, version: versionId });
  return (await read<{ marks: MarksFile }>(await fetch(`/api/gallery/version?${query.toString()}`, { method: 'DELETE' }))).marks;
}

export async function postMarkChange(change: MarkChange): Promise<MarksFile> {
  const answer = await read<{ marks: MarksFile }>(
    await fetch('/api/gallery/marks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) }),
  );
  return answer.marks;
}
