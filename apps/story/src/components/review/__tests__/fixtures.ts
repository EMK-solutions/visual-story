import type { FrameMark, KeyFrame } from '@/lib/key-frame-types';

export function frame(snapshotId: string, patch: Partial<KeyFrame> = {}): KeyFrame {
  return {
    id: `demo:a#${snapshotId}#h-${snapshotId}`,
    sourceKey: 'demo:a',
    snapshotId,
    hash: `h-${snapshotId}`,
    title: `Title ${snapshotId}`,
    index: 0,
    timeSeconds: 1,
    arrangement: 'row',
    count: 3,
    countBucket: '3',
    types: ['text'],
    moveIn: 'fade',
    role: 'detail',
    ...patch,
  } as KeyFrame;
}

export function mark(snapshotId: string, verdict: FrameMark['verdict'], hash = `h-${snapshotId}`, sourceKey = 'demo:a'): FrameMark {
  return { sourceKey, snapshotId, hash, verdict, note: '', at: '2026-12-15T10:00:00Z' };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
