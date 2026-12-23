import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { splitSegments, type KeyFramesSheet, type KeyVisualUse } from '@visual-flow/story-core';
import { DEFAULT_STORY_FORMAT, stagingOfScene } from '@/lib/story-format';
import type { StoryboardApproval, StoryboardNote } from '@/lib/storyboard-doc';
import { scenesFromScript, storyboardPlan } from '@/lib/storyboard-scenes';
import {
  ROUND_STEPS,
  chooseUpdateTargets,
  earlierEntry,
  isDone,
  mayRun,
  roundBriefSchema,
  roundNoteIds,
  roundNotes,
  roundScript,
  roundStateSchema,
  segmentIndex,
  settled,
  spentOf,
  withReserved,
  type LedgerEntry,
  type LedgerOutcome,
  type RoundBrief,
  type RoundState,
  type RoundStep,
  type RoundStory,
  type UpdateNotes,
  type UpdateTargets,
} from '../storyboard-round';

const APP = process.cwd();
const BUSINESS = path.join(APP, 'gallery', 'business');
const NOW = new Date('2026-12-19T10:00:00.000Z');

async function readBriefFile(name: string): Promise<unknown> {
  return JSON.parse(await readFile(path.join(APP, 'scripts', 'briefs', name), 'utf8'));
}

const readBrief = async (): Promise<RoundBrief> => roundBriefSchema.parse(await readBriefFile('storyboard-round1.json'));

const entry = (step: RoundStep, outcome: LedgerOutcome, costUsd: number | null, story = 'roadmap-update'): LedgerEntry => ({
  story,
  step,
  at: NOW.toISOString(),
  outcome,
  costUsd,
  seconds: 1,
});

describe('the brief of round 1', () => {
  it('parses, with the six stories in the order of the round, each a business story', async () => {
    const brief = await readBrief();
    const folders = new Set(await readdir(BUSINESS));
    expect(brief.stories.map((story) => story.id)).toEqual([
      'monthly-planning-board',
      'weekly-warehouse-status',
      'project-status-erp',
      'roadmap-update',
      'hiring-steps',
      'order-to-cash',
    ]);
    for (const story of brief.stories) expect(folders.has(story.id)).toBe(true);
    expect(brief.cap).toBe(3);
  });

  it('reads as before: every step, its id as key, 16:9 without a speaker', async () => {
    const brief = await readBrief();
    expect(brief.name).toBe('SB round 1');
    for (const story of brief.stories) expect(story).toMatchObject({ key: story.id, steps: [...ROUND_STEPS], format: DEFAULT_STORY_FORMAT });
  });

  it('refuses a story named twice and an unknown field', async () => {
    const brief = await readBrief();
    const first = brief.stories[0] as RoundStory;
    expect(roundBriefSchema.safeParse({ ...brief, stories: [first, first] }).success).toBe(false);
    expect(roundBriefSchema.safeParse({ ...brief, extra: 1 }).success).toBe(false);
    expect(roundBriefSchema.safeParse({ ...brief, stories: [{ ...first, frameNote: { ...first.frameNote, page: 2 } }] }).success).toBe(false);
  });

  it('keeps the words of every story and names one segment for each frame note', async () => {
    const brief = await readBrief();
    for (const story of brief.stories) {
      const file = story.scenes === null ? 'words.scenes.md' : 'words.narration.md';
      const words = await readFile(path.join(BUSINESS, story.id, file), 'utf8');
      const plan = storyboardPlan(scenesFromScript(roundScript(words, story.scenes)));
      expect(plan.problems, story.id).toEqual([]);
      expect(plan.segments, story.id).toEqual(splitSegments(words).map(({ text }) => text));
      expect(plan.scenes.length, story.id).toBe(story.scenes === null ? 2 : story.scenes.length);
      expect(segmentIndex(plan.segments, story.frameNote?.segmentStartsWith ?? ''), story.id).not.toBe(0);
    }
  });
});

describe('a brief with layouts (RS P4.7)', () => {
  const choice = { provider: 'openai', model: 'm' };
  const notes = { frameNote: { segmentStartsWith: 'The phone view', text: 'Show it.' }, keyVisualNote: 'Stronger.' };
  const story = { id: 'hiring-steps', steps: ['key-frames'], scenes: [{ title: 'All', from: 1 }] };
  const read = (...stories: unknown[]) => roundBriefSchema.safeParse({ about: '', cap: 1, model: choice, judge: choice, stories });
  const messageOf = (...stories: unknown[]) => read(...stories).error?.issues.map(({ message }) => message);

  it('takes one script under two keys, but a key only once', () => {
    expect(read({ ...story, key: 'one' }, { ...story, key: 'two' }).success).toBe(true);
    expect(messageOf({ ...story, key: 'one' }, { ...story, key: 'one' })).toEqual(['Each story may be named only once.']);
    expect(messageOf(story, { ...story, id: 'order-to-cash', key: 'hiring-steps' })).toEqual(['Each story may be named only once.']);
  });

  it('keeps the steps in the order of the round, each once', () => {
    expect(read({ ...story, steps: ['judge-animated', 'animated', 'key-frames', 'animated'] }).data?.stories[0]?.steps).toEqual(['key-frames', 'animated', 'judge-animated']);
  });

  it('refuses an update without both notes, and a step without the one it needs', () => {
    const noNotes = 'The step "update" needs a frame note and a key-visual note.';
    expect(messageOf({ ...story, steps: ['key-frames', 'update'] })).toEqual([noNotes]);
    expect(messageOf({ ...story, steps: ['key-frames', 'update'], frameNote: notes.frameNote })).toEqual([noNotes]);
    expect(read({ ...story, ...notes, steps: ['key-frames', 'update'] }).success).toBe(true);
    expect(messageOf({ ...story, ...notes, steps: ['update'] })).toEqual(['The step "update" needs the step "key-frames".']);
    expect(messageOf({ ...story, steps: ['animated', 'judge-key-frames'] })).toEqual(['The step "judge-key-frames" needs the step "key-frames".']);
    expect(messageOf({ ...story, steps: ['key-frames', 'judge-animated'] })).toEqual(['The step "judge-animated" needs the step "animated".']);
    expect(read({ ...story, steps: [] }).success).toBe(false);
  });

  it('refuses a share on a scene, which takes the room of the story', () => {
    const scenes = [{ title: 'All', from: 1, staging: { kind: 'beside', side: 'left', share: 70 } }];
    expect(messageOf({ ...story, scenes })).toEqual(['A scene takes the room of the story: write the "share" in its "format".']);
    expect(read({ ...story, format: { shape: '16:9', staging: scenes[0]?.staging } }).success).toBe(true);
  });

  it('refuses a scene whose layout does not fit the shape', () => {
    const scenes = [{ title: 'All', from: 1, staging: { kind: 'beside', side: 'left' } }];
    expect(read({ ...story, scenes }).success).toBe(true);
    expect(messageOf({ ...story, scenes, format: { shape: '9:16', staging: { kind: 'content' } } })).toEqual(['The layout "beside" does not fit a story in 9:16']);
  });
});

describe('the brief of the layout trial', () => {
  const LEFT = { kind: 'beside', side: 'left' };
  const RIGHT = { kind: 'beside', side: 'right' };
  const BELOW = { kind: 'stacked', speaker: 'bottom' };
  const CONTENT = { kind: 'content' };
  const each = (staging: unknown) => [staging, staging, staging];

  it('has its eight stories in order, with their shapes and layouts, and ten steps', async () => {
    const brief = roundBriefSchema.parse(await readBriefFile('speaker-room-trial.json'));
    expect(brief).toMatchObject({ name: 'Speaker room trial', cap: 3 });
    expect(brief.stories.map(({ key, id, format, scenes }) => [key, id, format.shape, scenes?.map((scene) => stagingOfScene(scene, format))])).toEqual([
      ['hiring-beside', 'hiring-steps', '16:9', each(LEFT)],
      ['warehouse-stacked', 'weekly-warehouse-status', '9:16', each(BELOW)],
      ['warehouse-beside', 'weekly-warehouse-status', '16:9', each(RIGHT)],
      ['hiring-stacked', 'hiring-steps', '9:16', each(BELOW)],
      ['hiring-over', 'hiring-steps', '16:9', each({ kind: 'over', corner: 'bottom-left' })],
      ['warehouse-over', 'weekly-warehouse-status', '9:16', each({ kind: 'over', corner: 'bottom-right' })],
      ['hiring-change', 'hiring-steps', '16:9', [LEFT, CONTENT, LEFT]],
      ['warehouse-change', 'weekly-warehouse-status', '9:16', [BELOW, CONTENT, BELOW]],
    ]);
    expect(brief.stories.flatMap(({ key, steps }) => steps.map((step) => `${key} ${step}`))).toHaveLength(10);
    expect(brief.stories.filter(({ steps }) => steps.includes('animated')).map(({ key }) => key)).toEqual(['hiring-change', 'warehouse-change']);
  });

  it('has room under its cap for every step at the highest cost expected', async () => {
    const brief = roundBriefSchema.parse(await readBriefFile('speaker-room-trial.json'));
    const highest: Partial<Record<RoundStep, number>> = { 'key-frames': 0.25, animated: 0.2 };
    const ledger: LedgerEntry[] = [];
    for (const story of brief.stories) {
      for (const step of story.steps) {
        expect(mayRun(ledger, step, brief.cap), `${story.key} ${step}`).toBe(true);
        ledger.push(entry(step, 'kept', highest[step] ?? 0, story.key));
      }
    }
    expect(spentOf(ledger)).toBe(2.4);
  });

  it('keeps the words of the scripts', async () => {
    const brief = roundBriefSchema.parse(await readBriefFile('speaker-room-trial.json'));
    for (const story of brief.stories) {
      const words = await readFile(path.join(BUSINESS, story.id, 'words.narration.md'), 'utf8');
      const plan = storyboardPlan(scenesFromScript(roundScript(words, story.scenes)));
      expect(plan.problems, story.key).toEqual([]);
      expect(plan.segments, story.key).toEqual(splitSegments(words).map(({ text }) => text));
      expect(plan.scenes.map(({ title }) => title), story.key).toEqual(story.scenes?.map(({ title }) => title));
    }
  });
});

describe('roundScript', () => {
  const four = 'p1\n\np2\n\np3\n\np4\n';
  const split = [
    { title: 'A', from: 1 },
    { title: 'B', from: 3 },
  ];

  it('returns the text unchanged without scenes', () => {
    expect(roundScript('any\r\ntext', null)).toBe('any\r\ntext');
  });

  it('cuts the paragraphs into titled scenes', () => {
    expect(roundScript(four, split)).toBe('# A\np1\n\np2\n\n# B\np3\n\np4\n');
  });

  it('reads CRLF as LF and several blank lines as one break', () => {
    expect(roundScript('p1\r\n\r\np2\r\n\r\np3\r\n\r\np4\r\n', split)).toBe('# A\np1\n\np2\n\n# B\np3\n\np4\n');
    expect(roundScript('  p1\n\n\n\n  p2\n \n\np3\n\n\np4', split)).toBe('# A\np1\n\np2\n\n# B\np3\n\np4\n');
  });

  it('throws on scenes that do not fit the words', () => {
    expect(() => roundScript(four, [{ title: 'A', from: 2 }])).toThrow(new Error('The first scene must start at paragraph 1.'));
    expect(() =>
      roundScript(four, [
        { title: 'A', from: 1 },
        { title: 'B', from: 3 },
        { title: 'C', from: 3 },
      ]),
    ).toThrow(new Error('Scene "C" must start after the scene before.'));
    expect(() =>
      roundScript(four, [
        { title: 'A', from: 1 },
        { title: 'B', from: 5 },
      ]),
    ).toThrow(new Error('Scene "B" starts at paragraph 5, but the words have 4.'));
  });
});

describe('segmentIndex', () => {
  const segments = ['Here is the board.', 'The portal is half done.', 'Two did not start.'];

  it('gives the 1-based index of the one segment that starts so', () => {
    expect(segmentIndex(segments, 'The portal')).toBe(2);
    expect(segmentIndex(segments, '   Two did')).toBe(3);
  });

  it('gives 0 for none and for two alike', () => {
    expect(segmentIndex(segments, 'Nothing')).toBe(0);
    expect(segmentIndex([...segments, 'The portal again.'], 'The portal')).toBe(0);
  });
});

describe('the spending guard', () => {
  it('sums the costs of the ledger', () => {
    expect(spentOf([entry('key-frames', 'kept', 0.05), entry('animated', 'not-kept', 0.1)])).toBe(0.15);
    expect(spentOf([])).toBe(0);
  });

  it('counts the reserve of a call without a cost', () => {
    expect(spentOf([entry('update', 'error', null)])).toBe(0.35);
    expect(spentOf([entry('animated', 'kept', null)])).toBe(0.6);
    expect(spentOf([entry('key-frames', 'not-kept', null), entry('judge-animated', 'kept', 0.02)])).toBe(0.62);
  });

  it('counts skipped entries as nothing', () => {
    expect(spentOf([entry('animated', 'skipped-budget', null), entry('update', 'skipped-missing', null)])).toBe(0);
  });

  it('allows a call that reaches the cap exactly and refuses one cent more', () => {
    const toCap = [entry('animated', 'kept', 1.2), entry('animated', 'kept', 1.2)];
    expect(spentOf(toCap)).toBe(2.4);
    expect(mayRun(toCap, 'key-frames', 3)).toBe(true);
    const centMore = [...toCap, entry('judge-animated', 'kept', 0.01)];
    expect(mayRun(centMore, 'key-frames', 3)).toBe(false);
  });

  it('counts the reserve of a call with an unknown cost before the next one', () => {
    const ledger = [entry('animated', 'kept', 2.35), entry('update', 'kept', null)];
    expect(spentOf(ledger)).toBe(2.7);
    expect(mayRun(ledger, 'judge-animated', 3)).toBe(true);
    expect(mayRun(ledger, 'update', 3)).toBe(false);
    const withError = [...ledger, entry('judge-key-frames', 'error', null)];
    expect(spentOf(withError)).toBe(2.82);
    expect(mayRun(withError, 'judge-animated', 3)).toBe(true);
    expect(mayRun(withError, 'key-frames', 3)).toBe(false);
  });

  it('is not fooled by floating sums of many small costs', () => {
    const tenths = Array.from({ length: 27 }, () => entry('judge-key-frames', 'kept', 0.1));
    expect(mayRun(tenths.slice(3), 'key-frames', 3)).toBe(true);
    expect(mayRun(tenths.slice(2), 'key-frames', 3)).toBe(false);
  });

  it('counts a started call until its outcome takes its place', () => {
    const at = NOW.toISOString();
    const before = [entry('key-frames', 'kept', 0.1)];
    const started = withReserved(before, 'roadmap-update', 'animated', at);
    expect(spentOf(started)).toBe(0.7);
    expect(isDone(started, 'roadmap-update', 'animated')).toBe(false);
    expect(settled(started, entry('animated', 'kept', 0.15))).toEqual([...before, entry('animated', 'kept', 0.15)]);
    expect(before).toHaveLength(1);
  });

  it('keeps the reserve of a killed call when the step runs again or is skipped', () => {
    const killed = withReserved([], 'roadmap-update', 'animated', NOW.toISOString());
    const again = settled(withReserved(killed, 'roadmap-update', 'animated', NOW.toISOString()), entry('animated', 'kept', 0.15));
    expect(again.map(({ outcome }) => outcome)).toEqual(['reserved', 'kept']);
    expect(spentOf(again)).toBe(0.75);
    expect(settled(killed, entry('animated', 'skipped-budget', 0)).map(({ outcome }) => outcome)).toEqual(['reserved', 'skipped-budget']);
    expect(settled(killed, entry('key-frames', 'kept', 0.1)).map(({ outcome }) => outcome)).toEqual(['reserved', 'kept']);
  });

  it('counts what earlier rounds spent from the start', () => {
    const ledger = [earlierEntry(2.41, NOW.toISOString())];
    expect(spentOf(ledger)).toBe(2.41);
    expect(mayRun(ledger, 'key-frames', 3)).toBe(false);
    expect(mayRun([earlierEntry(2.4, NOW.toISOString())], 'key-frames', 3)).toBe(true);
    expect(isDone(ledger, 'roadmap-update', 'key-frames')).toBe(false);
  });

  it('tells which steps are done', () => {
    const ledger = [
      entry('key-frames', 'kept', 0.05),
      entry('animated', 'not-kept', 0.1),
      entry('update', 'skipped-missing', 0),
      entry('judge-key-frames', 'error', null),
      entry('judge-animated', 'skipped-budget', 0),
      entry('update', 'kept', 0.1, 'hiring-steps'),
    ];
    expect(isDone(ledger, 'roadmap-update', 'key-frames')).toBe(true);
    expect(isDone(ledger, 'roadmap-update', 'animated')).toBe(true);
    expect(isDone(ledger, 'roadmap-update', 'update')).toBe(true);
    expect(isDone(ledger, 'roadmap-update', 'judge-key-frames')).toBe(false);
    expect(isDone(ledger, 'roadmap-update', 'judge-animated')).toBe(false);
    expect(isDone(ledger, 'hiring-steps', 'key-frames')).toBe(false);
  });
});

const row = (n: number, sceneId = 'scene-a') => ({ snapshotId: `p${n}`, sceneId, title: `Frame ${n}`, segmentIds: [`s${n}`], hint: null });
const visual = (id: string, frames: string[]): KeyVisualUse => ({ id, name: id, role: `the ${id}`, elementId: `${id}-el`, frames });
const sheetOf = (rows: number, keyVisuals: KeyVisualUse[]): KeyFramesSheet => ({
  rows: Array.from({ length: rows }, (_, index) => row(index + 1)),
  keyVisuals,
  blocks: [],
});

describe('chooseUpdateTargets', () => {
  it('notes the frame of the segment, approves the first other frame and picks the key visual in the most frames outside it', () => {
    const sheet = sheetOf(4, [visual('board', ['p1', 'p2', 'p3', 'p4']), visual('tile', ['p2', 'p3']), visual('card', ['p3', 'p4']), visual('dot', ['p4'])]);
    expect(chooseUpdateTargets(sheet, 'v1', 2)).toEqual({ basedOn: 'v1', frameId: 'p2', approvedFrameId: 'p1', keyVisualId: 'tile', keyVisualCase: 'applicable' });
  });

  it('approves the second frame when the first is noted', () => {
    const sheet = sheetOf(4, [visual('tile', ['p2', 'p3']), visual('card', ['p1', 'p3', 'p4'])]);
    expect(chooseUpdateTargets(sheet, 'v1', 1)).toEqual({ basedOn: 'v1', frameId: 'p1', approvedFrameId: 'p2', keyVisualId: 'card', keyVisualCase: 'applicable' });
  });

  it('picks the key visual in the most frames, blocked, when all are in the approved frame', () => {
    const sheet = sheetOf(4, [visual('tile', ['p1', 'p2']), visual('board', ['p1', 'p2', 'p3'])]);
    expect(chooseUpdateTargets(sheet, 'v2', 3)).toEqual({ basedOn: 'v2', frameId: 'p3', approvedFrameId: 'p1', keyVisualId: 'board', keyVisualCase: 'blocked' });
  });

  it('has no key-visual note without key visuals', () => {
    expect(chooseUpdateTargets(sheetOf(3, []), 'v1', 2)).toEqual({ basedOn: 'v1', frameId: 'p2', approvedFrameId: 'p1', keyVisualId: null, keyVisualCase: 'none' });
  });

  it('approves nothing on a sheet of one frame, and every key visual is a candidate', () => {
    const sheet = sheetOf(1, [visual('tile', ['p1']), visual('board', ['p1'])]);
    expect(chooseUpdateTargets(sheet, 'v1', 1)).toEqual({ basedOn: 'v1', frameId: 'p1', approvedFrameId: null, keyVisualId: 'tile', keyVisualCase: 'applicable' });
  });

  it('finds a segment among several of one frame', () => {
    const sheet: KeyFramesSheet = { rows: [row(1), { ...row(2), segmentIds: ['s2', 's3'] }], keyVisuals: [], blocks: [] };
    expect(chooseUpdateTargets(sheet, 'v1', 3)).toMatchObject({ frameId: 'p2', approvedFrameId: 'p1' });
  });

  it('names the problem when no frame covers the segment', () => {
    expect(chooseUpdateTargets(sheetOf(4, []), 'v1', 9)).toEqual({ problem: 'No key frame covers segment s9.' });
  });
});

describe('roundNotes', () => {
  const story: UpdateNotes = {
    frameNote: { segmentStartsWith: 'The phone view', text: 'Show the tile in Next.' },
    keyVisualNote: 'Make this stand out more.',
  };
  const targets: UpdateTargets = { basedOn: 'v1', frameId: 'p2', approvedFrameId: 'p1', keyVisualId: 'tile', keyVisualCase: 'applicable' };

  it('writes the frame note, the key-visual note and the approval on the base version', () => {
    const ids = roundNoteIds(targets);
    const result = roundNotes({ notes: [], approvals: [] }, targets, story, NOW);
    expect(result.notes).toEqual([
      { id: ids.frame, scope: 'frame', target: 'p2', versionId: 'v1', text: 'Show the tile in Next.', at: NOW.toISOString() },
      { id: ids.keyVisual, scope: 'key-visual', target: 'tile', versionId: 'v1', text: 'Make this stand out more.', at: NOW.toISOString() },
    ]);
    expect(result.approvals).toEqual([{ versionId: 'v1', frameId: 'p1', at: NOW.toISOString() }]);
  });

  it('keeps the notes of other versions and never changes the input', () => {
    const other: StoryboardNote = { id: 'n-v2-story', scope: 'story', versionId: 'v2', text: 'Calmer.', at: NOW.toISOString() };
    const notes: readonly StoryboardNote[] = Object.freeze([other]);
    const approvals: readonly StoryboardApproval[] = Object.freeze([{ versionId: 'v2', frameId: 'p1', at: NOW.toISOString() }]);
    const result = roundNotes({ notes, approvals }, targets, story, NOW);
    expect(result.notes[0]).toBe(other);
    expect(result.notes).toHaveLength(3);
    expect(result.approvals).toHaveLength(2);
    expect(notes).toEqual([other]);
    expect(approvals).toHaveLength(1);
  });

  it('writes only the frame note without a key visual, and leaves the approvals without an approved frame', () => {
    const approvals: StoryboardApproval[] = [];
    const result = roundNotes({ notes: [], approvals }, { ...targets, keyVisualId: null, keyVisualCase: 'none', approvedFrameId: null }, story, NOW);
    expect(result.notes.map((note) => note.scope)).toEqual(['frame']);
    expect(result.approvals).toBe(approvals);
  });

  it('names the ids of the two notes', () => {
    const ids = roundNoteIds(targets);
    expect(ids.frame).toMatch(/^n-v1-frame-[0-9a-z]+$/);
    expect(ids.keyVisual).toMatch(/^n-v1-key-visual-[0-9a-z]+$/);
    expect(roundNoteIds({ ...targets, keyVisualId: null }).keyVisual).toBeNull();
  });
});

describe('roundStateSchema', () => {
  const state: RoundState = {
    schema: 1,
    stamp: '2026-12-19T10-00-00.000Z',
    briefFile: 'scripts/briefs/storyboard-round1.json',
    cap: 3,
    host: 'http://localhost:3001',
    createdAt: NOW.toISOString(),
    stories: {
      'roadmap-update': {
        storyboardId: 'sb-round-1-roadmap-update-1a2b3c',
        segments: ['Here is our roadmap.'],
        scenes: 2,
        frameNoteSegment: 6,
        estimate: { 'key-frames': { basis: 'none' } },
        versions: { 'key-frames': 'v1' },
        targets: { basedOn: 'v1', frameId: 'p2', approvedFrameId: 'p1', keyVisualId: null, keyVisualCase: 'none' },
      },
    },
    ledger: [entry('key-frames', 'kept', 0.05), { ...entry('update', 'error', null), detail: 'Status 500.', file: 'roadmap-update/update.json' }, ...withReserved([], 'roadmap-update', 'judge-key-frames', NOW.toISOString())],
  };

  it('reads back a ledger written to disk, as after a crash', () => {
    const read = roundStateSchema.parse(JSON.parse(JSON.stringify(state)));
    expect(read).toEqual(state);
    expect(spentOf(read.ledger)).toBe(0.52);
    expect(isDone(read.ledger, 'roadmap-update', 'update')).toBe(false);
  });

  it('refuses an unknown outcome', () => {
    const broken = { ...state, ledger: [{ ...entry('key-frames', 'kept', 0.05), outcome: 'paid' }] };
    expect(roundStateSchema.safeParse(JSON.parse(JSON.stringify(broken))).success).toBe(false);
  });
});
