import type { SectionId } from '@/lib/sections';
import type { GalleryCounts, GalleryList, GalleryPatternSummary } from '@/lib/gallery-types';

export const COUNTS: GalleryCounts = {
  keyStills: 3,
  seconds: 12.4,
  carryOrTransform: 0.5,
  camera: null,
  replace: 0.25,
  leads: 2,
  medianFill: 0.4,
  pictureFaults: 1,
  motionFaults: 0,
  wordsMatch: true,
};

export function pattern(id: string, group: string, versionIds: string[], section: SectionId = 'patterns'): GalleryPatternSummary {
  return {
    id,
    title: `Title ${id}`,
    group,
    section,
    phase: 'G0',
    useCase: null,
    words: 'Line one.\nLine two.',
    versions: versionIds.map((versionId) => ({ id: versionId, label: `Version ${versionId}`, style: 'calm', ok: true, issues: [] })),
  };
}

export const LIST: GalleryList = {
  patterns: [pattern('GAL-AAA-01', 'Counting', ['a', 'b']), pattern('GAL-BBB-01', 'Counting', ['a']), pattern('GAL-CCC-01', 'Maps', ['a'], 'maps')],
  marks: { marks: [{ patternId: 'GAL-AAA-01', versionId: 'a', verdict: 'good', note: '', at: '2026-12-15T10:00:00Z' }], best: { 'GAL-AAA-01': 'a' } },
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
