import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { estimateMeasurer, parseProject } from '@visual-flow/story-core';
import { FRAME_AREA_IDS, FRAME_AREA_PROJECTS, frameAreaStory, type FrameAreaId } from '@/components/frame-area-demos';
import { frameAreasDir, readFrameAreaAnswer } from '@/lib/server/frame-areas';
import { v3Words } from '@/lib/server/v3-run';
import { createCanvasMeasurer } from '../canvas-measurer';
import { assembleMeasured, layoutSourceOf } from '../measured-layout';

type Json = Record<string, unknown> & { theme?: Record<string, unknown> };

/** What the browser path must give with the estimate: the stored project, drawn in Inter. */
const inInter = (raw: Json) => ({ ...raw, theme: { ...(raw.theme ?? { palette: {} }), font: 'inter' } });

function expectStored(raw: Json, answer: unknown) {
  const stored = parseProject(raw);
  const source = layoutSourceOf(stored, answer);
  expect(source).not.toBeNull();
  if (source === null) return;
  const layout = assembleMeasured(source, stored, estimateMeasurer, 'inter');
  expect(layout.status).toBe('ready');
  if (layout.status !== 'ready') return;
  expect(layout.faults).toEqual([]);
  expect(layout.boxes.changed).toBe(0);
  expect(JSON.parse(JSON.stringify(layout.project))).toEqual(inInter(raw));
}

describe('the browser path with the estimate gives the stored project', () => {
  it.each(FRAME_AREA_IDS)('hand story %s', async (id) => {
    expect(frameAreaStory(id).story.id).toBe(id);
    expectStored(FRAME_AREA_PROJECTS[id] as Json, await readFrameAreaAnswer(id));
  });

  const DRAFT_VERSIONS = { sol: 'gpt-6.2-sol', opus: 'claude-opus-5-5' } as const;
  const drafts: Array<readonly [FrameAreaId, 'sol' | 'opus']> = [
    ['fa-four-corners', 'sol'],
    ['fa-keep-goal', 'sol'],
    ['fa-org-chart', 'sol'],
    ['fa-planning-board', 'sol'],
    ['fa-quarterly-results', 'sol'],
    ['fa-food-bank-history', 'opus'],
    ['fa-genetics', 'opus'],
    ['fa-now-next-later', 'opus'],
    ['fa-old-new', 'opus'],
    ['fa-place-route', 'opus'],
  ];
  it.each(drafts)('draft %s by %s', async (id, key) => {
    const words = await v3Words(id);
    const galleryDir = path.join(process.cwd(), words.galleryDir ?? '');
    const file = (await readdir(galleryDir)).find((name) => name.startsWith(`v3-${key}-`) && name.endsWith(`${DRAFT_VERSIONS[key]}.project.json`));
    expect(file).toBeDefined();
    const raw = JSON.parse(await readFile(path.join(galleryDir, file ?? ''), 'utf8')) as Json;
    const answer: unknown = JSON.parse(await readFile(path.join(frameAreasDir(), 'drafts', `${id}.${key}.answer.json`), 'utf8'));
    expectStored(raw, answer);
  });
});

describe('the browser path with a real measurer (TM P4.fix)', () => {
  /** The canvas measurer on a fake canvas as wide as Inter on average: 0.507 em per character (the P4 review's measurer). */
  const REAL = createCanvasMeasurer({ textWidth: (font, text) => text.length * Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 0) * 0.507 });

  it('assembles Zoom into Genetics without a false cut-off of its compact names', async () => {
    const stored = parseProject(FRAME_AREA_PROJECTS['fa-genetics']);
    const source = layoutSourceOf(stored, await readFrameAreaAnswer('fa-genetics'));
    expect(source).not.toBeNull();
    if (source === null) return;
    const layout = assembleMeasured(source, stored, REAL, 'inter');
    expect(layout.status).toBe('ready');
    if (layout.status !== 'ready') return;
    expect(layout.faults).toEqual([]);
    expect(layout.boxes.changed).toBeGreaterThan(0);
  });
});
