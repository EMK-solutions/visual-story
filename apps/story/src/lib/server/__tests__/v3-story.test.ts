import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { freeSegments, scenePlan, splitSegments, type FreeSegment } from '@visual-flow/story-core';
import { FRAME_AREA_IDS, FRAME_AREA_STORIES, type FrameAreaId } from '@/components/frame-area-demos';
import { frameAreasDir, frameAreaWordsPath } from '../frame-areas';
import { isKnownIcon } from '../icons';
import { v3Words } from '../v3-run';
import { checkV3Answer } from '../v3-story';

const segmentsOf = (texts: readonly string[]): FreeSegment[] => texts.map((text, index) => ({ id: `s${index + 1}`, text }));
const camera = { x: 0, y: 0, width: 1920, height: 1080 };

/** A small v3 answer: one picture, one text in `main`, and the elements given. */
function answer(extra: { elements?: unknown[]; snapshot?: Record<string, unknown>; icons?: Record<string, unknown>; scenes?: unknown[] } = {}) {
  return {
    title: 'Seats',
    ...(extra.icons ? { icons: extra.icons } : {}),
    elements: [{ id: 'note', content: { kind: 'text', text: 'Twenty seats', style: 'title', align: 'center' } }, ...(extra.elements ?? [])],
    snapshots: [{ id: 'p1', title: 'Seats', kind: 'key', camera, areas: { template: 'main' }, contents: { main: { ids: ['note'] } }, ...extra.snapshot }],
    transitions: [],
    scenes: extra.scenes ?? [{ id: 'seats', title: 'Seats', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
  };
}

const ONE = segmentsOf(['The room has twenty seats.']);

describe('checkV3Answer with layouts', () => {
  const TWO = segmentsOf(['The room has twenty seats.', 'All of them are taken.']);
  const beat = (id: string, segment: string) => ({ id, snapshotId: 'p1', speechSegmentId: segment });
  /** No camera: its shape would have to fit the layout. */
  const written = answer({ snapshot: { camera: undefined, staging: { kind: 'speaker' } } });

  it('ignores a "staging" of the model, with and without them', () => {
    const plain = checkV3Answer(JSON.stringify(written), ONE, 'x').project;
    expect(plain?.story.snapshots.some((snapshot) => 'staging' in snapshot)).toBe(false);
    const { project } = checkV3Answer(JSON.stringify(written), ONE, 'x', { layout: { shape: '9:16', scenes: [{ first: 1, last: 1, staging: { kind: 'stacked', speaker: 'top' } }] } });
    expect(project?.frame.designHeight).toBe(1920);
    expect(project?.story.snapshots[0]?.staging).toEqual({ kind: 'stacked', speaker: 'top' });
  });

  it('assembles nothing when one picture would have two', () => {
    const scenes = [{ id: 'a', title: 'A', beats: [beat('b1', 's1')] }, { id: 'b', title: 'B', beats: [beat('b2', 's2')] }];
    const layout = { shape: '16:9' as const, scenes: [{ first: 1, last: 1, staging: { kind: 'beside' as const, side: 'left' as const } }, { first: 2, last: 2, staging: { kind: 'content' as const } }] };
    const { project, faults } = checkV3Answer(JSON.stringify(answer({ snapshot: { camera: undefined }, scenes })), TWO, 'x', { layout });
    expect(project).toBeNull();
    expect(faults).toEqual(['Snapshot "p1" is shown in scenes with different layouts, so it cannot fit both. Give each scene a snapshot of its own.']);
  });
});

describe('checkV3Answer with the hand answers', () => {
  it.each(FRAME_AREA_IDS)('%s gives no faults and the stored project', async (id) => {
    const text = await readFile(path.join(frameAreasDir(), `${id}.answer.json`), 'utf8');
    const segments = freeSegments(await readFile(frameAreaWordsPath(id), 'utf8'));
    const stored: unknown = JSON.parse(await readFile(path.join(frameAreasDir(), `${id}.project.json`), 'utf8'));
    const { project, faults } = checkV3Answer(text, segments, id, { isKnownIcon });
    expect(faults).toEqual([]);
    expect(project).toEqual(stored);
  });

  it('keeps the scenes of the planning board', async () => {
    const id = 'fa-planning-board';
    const text = await readFile(path.join(frameAreasDir(), `${id}.answer.json`), 'utf8');
    const scened = await readFile(path.join(process.cwd(), 'gallery', FRAME_AREA_STORIES[id].gallery ?? '', 'words.scenes.md'), 'utf8');
    const plan = scenePlan(scened, (spoken) => splitSegments(spoken).map(({ text: words }) => words));
    expect(plan.scenes).toHaveLength(2);
    const { project, faults } = checkV3Answer(text, segmentsOf(plan.segments), id, { scenes: plan.scenes, isKnownIcon });
    expect(faults).toEqual([]);
    expect(project).not.toBeNull();
  });
});

/** N9: the drafts of P6 (`frame-areas/drafts/<id>.<key>.answer.json`) compile with no faults to their gallery versions. */
const DRAFT_FILE = /^(fa-[a-z-]+)\.(sol|opus)\.answer\.json$/;
const DRAFT_VERSIONS = { sol: 'gpt-6.2-sol', opus: 'claude-opus-5-5' } as const;

describe('checkV3Answer with the drafts', () => {
  it('finds the ten drafts', async () => {
    const names = (await readdir(path.join(frameAreasDir(), 'drafts'))).filter((name) => DRAFT_FILE.test(name));
    expect(names).toHaveLength(10);
  });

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
  it.each(drafts)('%s by %s gives no faults and the stored gallery project', async (id, key) => {
    const words = await v3Words(id);
    const text = await readFile(path.join(frameAreasDir(), 'drafts', `${id}.${key}.answer.json`), 'utf8');
    const galleryDir = path.join(process.cwd(), words.galleryDir ?? '');
    const file = (await readdir(galleryDir)).find((name) => name.startsWith(`v3-${key}-`) && name.endsWith(`${DRAFT_VERSIONS[key]}.project.json`));
    expect(file).toBeDefined();
    const stored: unknown = JSON.parse(await readFile(path.join(galleryDir, file ?? ''), 'utf8'));
    const { project, faults } = checkV3Answer(text, segmentsOf(words.segments), 'v3-story', { scenes: words.scenes, isKnownIcon });
    expect(faults).toEqual([]);
    expect(project).toEqual(stored);
  });
});

describe('checkV3Answer', () => {
  it('reads a fenced answer, and refuses one that is not JSON', () => {
    expect(checkV3Answer('The story is a room.', ONE, 'x')).toEqual({ project: null, faults: ['The answer is not valid JSON.'] });
    const fenced = checkV3Answer(`\`\`\`json\n${JSON.stringify(answer())}\n\`\`\``, ONE, 'x', { isKnownIcon });
    expect(fenced.faults).toEqual([]);
    expect(fenced.project).not.toBeNull();
  });

  it("stops at the author's scenes", () => {
    const scenes = [
      { title: 'Room', description: '', first: 1, last: 1 },
      { title: 'Seats', description: '', first: 2, last: 2 },
    ];
    const two = segmentsOf(['The room has twenty seats.', 'Five are booked.']);
    const written = answer({ scenes: [{ id: 'all', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1', moreSegmentIds: ['s2'] }] }] });
    const { project, faults } = checkV3Answer(JSON.stringify(written), two, 'x', { scenes });
    expect(project).toBeNull();
    expect(faults).toEqual(['The author gave 2 scenes and the answer has 1. Make exactly the author\'s scenes: 1 "Room": s1 to s1; 2 "Seats": s2 to s2.']);
  });

  it('finds Lucide icons the player does not know, in an element and in a panel child', () => {
    const elements = [
      { id: 'bad', content: { kind: 'icon', icon: 'lucide:not-an-icon' } },
      { id: 'card', content: { kind: 'panel', type: 'card', width: 400, height: 200, children: [{ id: 'card-icon', content: { kind: 'icon', icon: 'lucide:not-an-icon' }, box: { x: 20, y: 20, width: 160, height: 160 } }] } },
      { id: 'shelf', content: { kind: 'icon', icon: 'custom:shelf' } },
      { id: 'team', content: { kind: 'icon', icon: 'lucide:users' } },
    ];
    const snapshot = { contents: { main: { arrange: 'row', ids: ['note', 'bad', 'card', 'shelf', 'team'] } } };
    const icons = { shelf: { viewBox: '0 0 24 24', paths: ['M3 6h18'], strokeWidth: 2 } };
    const { faults } = checkV3Answer(JSON.stringify(answer({ elements, snapshot, icons })), ONE, 'x', { isKnownIcon });
    const iconFaults = faults.filter((fault) => fault.includes('Lucide'));
    expect(iconFaults).toEqual([
      'Element "bad": "lucide:not-an-icon" is no Lucide icon the player knows. Pick another, or draw your own in "icons" and use "custom:<id>".',
      'Element "card-icon": "lucide:not-an-icon" is no Lucide icon the player knows. Pick another, or draw your own in "icons" and use "custom:<id>".',
    ]);
  });

  it('measures and draws the story in the font given', () => {
    const { project, faults } = checkV3Answer(JSON.stringify(answer()), ONE, 'x', { isKnownIcon, font: 'lora' });
    expect(faults).toEqual([]);
    expect(project?.theme?.font).toBe('lora');
  });

  it('does not refuse a snapshot for its walkthrough field', () => {
    const elements = [{ id: 'topic', content: { kind: 'text', text: 'Topic', style: 'title' } }];
    const snapshot = { areas: { template: 'aside-main' }, contents: { main: { ids: ['note'] } }, walkthrough: { ids: ['topic'] } };
    const { faults } = checkV3Answer(JSON.stringify(answer({ elements, snapshot })), ONE, 'x', { isKnownIcon });
    expect(faults.filter((fault) => fault.includes('"walkthrough" is not a field'))).toEqual([]);
  });
});
