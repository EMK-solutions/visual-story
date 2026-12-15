import type { Project } from '@visual-flow/story-core';
import type { FrameMarkChange, FrameMarksFile, KeyFrameList } from '@/lib/key-frame-types';

/** Browser calls to the key-frame routes. Each throws a `KeyFramesApiError` with the route's plain `error` text. */
export class KeyFramesApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KeyFramesApiError';
  }
}

async function read<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new KeyFramesApiError(data.error ?? `Request failed (${response.status})`);
  return data;
}

export async function fetchKeyFrames(): Promise<KeyFrameList> {
  return read(await fetch('/api/key-frames', { cache: 'no-store' }));
}

export async function fetchSourceProject(key: string): Promise<Project> {
  const query = new URLSearchParams({ source: key });
  const answer = await read<{ project: Project }>(await fetch(`/api/key-frames/project?${query.toString()}`, { cache: 'no-store' }));
  return answer.project;
}

export async function fetchFrameMarks(): Promise<FrameMarksFile> {
  const answer = await read<{ marks: FrameMarksFile }>(await fetch('/api/key-frames/marks', { cache: 'no-store' }));
  return answer.marks;
}

export async function postFrameMark(change: FrameMarkChange): Promise<FrameMarksFile> {
  const answer = await read<{ marks: FrameMarksFile }>(
    await fetch('/api/key-frames/marks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) }),
  );
  return answer.marks;
}
