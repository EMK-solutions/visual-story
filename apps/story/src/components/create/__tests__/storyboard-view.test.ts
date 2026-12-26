import { KEY_FRAMES_BLOCKS_FIXTURE, KEY_FRAMES_FIXTURES, assembleKeyFrames, stopTime, storylineOutline, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { contrastWarnings, hintWords, sheetOfVersion, storyboardView, versionMeta } from '../storyboard-view';
import { storedDoc } from './fake-api';

const { parcel } = KEY_FRAMES_FIXTURES;
const assembled = assembleKeyFrames(parcel.answer, parcel.segments, 'parcel');
const project = assembled.project as Project;
const answerText = JSON.stringify(parcel.answer);
const view = storyboardView(project, sheetOfVersion(project, answerText));
const frames = view.scenes.flatMap((scene) => scene.frames);
const frameOf = (label: string) => frames.find((frame) => frame.label === label);

describe('storyboardView blocks', () => {
  it('lists the parcel blocks with their frame labels and the time of their close-up', () => {
    expect(view.blocks.map((one) => one.block.id)).toEqual(['element:warehouse', 'element:parcel', 'element:title', 'element:house']);
    const parcelBlock = view.blocks.find((one) => one.block.id === 'element:parcel');
    expect(parcelBlock).toMatchObject({ frameLabels: ['1.2', '2.1', '2.2'], copies: [], stillSeconds: frameOf('1.2')?.seconds });
  });

  it('gives a template block its copies with their frame labels', () => {
    const steps = assembleKeyFrames(KEY_FRAMES_BLOCKS_FIXTURE.answer, KEY_FRAMES_BLOCKS_FIXTURE.segments, 'steps').project as Project;
    const stepsView = storyboardView(steps, sheetOfVersion(steps, JSON.stringify(KEY_FRAMES_BLOCKS_FIXTURE.answer)));
    const step = stepsView.blocks.find((one) => one.block.id === 'template:step');
    expect(step?.copies.map((copy) => [copy.elementId, copy.frameLabels])).toEqual([
      ['brief', ['1.1', '1.2', '1.3']],
      ['call', ['1.1', '1.2', '1.3']],
      ['offer', ['1.1', '1.2', '1.3']],
    ]);
  });

  it('has no blocks for a missing answer on the parcel', () => {
    expect(sheetOfVersion(project, null).blocks).toEqual([]);
  });
});

describe('storyboardView', () => {
  it('groups the key frames by scene and numbers them', () => {
    expect(view.scenes.map((scene) => [scene.title, scene.frames.map((frame) => frame.label)])).toEqual([
      ['In the warehouse', ['1.1', '1.2']],
      ['On the road', ['2.1', '2.2']],
    ]);
  });

  it('gives the first frame no hint and its segments their numbers', () => {
    const first = frameOf('1.1');
    expect(first?.isFirst).toBe(true);
    expect(first?.hint).toBeNull();
    expect(first?.segments).toEqual([{ number: 1, text: 'Every order starts in our warehouse.' }]);
  });

  it('shows what a hint keeps by key visual name', () => {
    const second = frameOf('1.2');
    expect(second?.hint && hintWords(second.hint)).toBe('build');
    expect(second?.keeps).toEqual(['title', 'The warehouse']);
    const last = frameOf('2.2');
    expect(last?.hint && hintWords(last.hint)).toBe('move + count');
  });

  it('times each frame at the stop of its beat, rising through the story', () => {
    const beats = storylineOutline(project).scenes.flatMap((scene) => scene.beats);
    for (const frame of frames) {
      const beat = beats.find((one) => one.snapshotId === frame.snapshotId);
      expect(frame.seconds).toBe(beat ? stopTime(beat) : NaN);
    }
    frames.slice(1).forEach((frame, index) => expect(frame.seconds).toBeGreaterThan(frames[index]?.seconds ?? Infinity));
  });

  it('lists the frames a key visual is seen in', () => {
    expect(view.keyVisuals.find((visual) => visual.id === 'parcel')?.frameLabels).toEqual(['1.2', '2.1', '2.2']);
  });

  it('rebuilds the sheet of the assembly from the answer text', () => {
    expect(sheetOfVersion(project, answerText)).toEqual(assembled.sheet);
  });

  it('names only what really stays, also for an answer stored with more', () => {
    const [, into] = view.scenes.flatMap((scene) => scene.frames);
    const answer = structuredClone(parcel.answer) as { snapshots: Array<{ hint?: { keeps: string[] } }> };
    for (const { hint } of answer.snapshots) hint?.keeps.push('house');
    const row = sheetOfVersion(project, JSON.stringify(answer)).rows.find((one) => one.snapshotId === into?.snapshotId);
    expect(row?.hint?.keeps).toEqual(assembled.sheet?.rows.find((one) => one.snapshotId === into?.snapshotId)?.hint?.keeps);
  });

  it('gives rows without hints and no key visuals for a missing or unreadable answer', () => {
    for (const answer of [null, 'not json']) {
      const sheet = sheetOfVersion(project, answer);
      expect(sheet.rows.map((row) => row.snapshotId)).toEqual(assembled.sheet?.rows.map((row) => row.snapshotId));
      expect(sheet.rows.every((row) => row.hint === null)).toBe(true);
      expect(sheet.keyVisuals).toEqual([]);
    }
  });

  it('numbers a segment by its position when its id is not s<n>', () => {
    const renamed: Project = { ...project, speech: { segments: project.speech.segments.map((segment) => ({ ...segment, id: `line-${segment.id}` })) } };
    const story = { ...renamed.story, scenes: Object.fromEntries(Object.entries(renamed.story.scenes).map(([id, scene]) => [id, { ...scene, beats: scene.beats.map((beat) => ({ ...beat, speechSegmentId: `line-${beat.speechSegmentId}` })) }])) };
    const odd = storyboardView({ ...renamed, story }, sheetOfVersion({ ...renamed, story }, answerText));
    expect(odd.scenes[0]?.frames.map((frame) => frame.segments.map((segment) => segment.number))).toEqual([[1], [2]]);
  });
});

describe('versionMeta', () => {
  const base = storedDoc().versions[0] as StoryboardVersion;
  const made = (over: Partial<StoryboardVersion>, input: Record<string, unknown> = {}): StoryboardVersion => ({
    ...base,
    ...over,
    input: { ...base.input, model: { provider: 'openai', id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' }, run: { at: '2026-12-01T11:00:00.000Z', attempts: 2, faults: 0, costUsd: 0.04, seconds: 41 }, ...input },
  });

  it('tells who made it, in how many answers, how long, what it cost and the faults left', () => {
    expect(versionMeta(made({ seconds: 41, costUsd: 0.0414 }))).toBe('GPT-6.2 Sol · 2 answers · 41 s · $0.04 · no faults left');
  });

  it('uses singular forms and leaves out a missing cost', () => {
    const one = made({ seconds: 41, costUsd: null }, { run: { at: 'x', attempts: 1, faults: 1, costUsd: null, seconds: 41 } });
    expect(versionMeta(one)).toBe('GPT-6.2 Sol · 1 answer · 41 s · 1 fault left');
  });

  it('says that a new look was made without a model, not that it took no time', () => {
    const look = made({ mode: 'look', basedOn: 'v1', seconds: 0, costUsd: 0 }, { run: { at: 'x', attempts: 0, faults: 0, costUsd: 0, seconds: 0 } });
    expect(versionMeta(look)).toBe('GPT-6.2 Sol · new look without a model · no faults left');
    const faulty = made({ mode: 'look', basedOn: 'v1', seconds: 0, costUsd: 0 }, { run: { at: 'x', attempts: 0, faults: 2, costUsd: 0, seconds: 0 } });
    expect(versionMeta(faulty)).toBe('GPT-6.2 Sol · new look without a model · 2 faults left');
  });

  it('marks an agent', () => {
    expect(versionMeta(made({ seconds: 41, costUsd: 0.04 }, { made: 'agent' }))).toMatch(/^GPT-6\.2 Sol \(agent\) · /);
  });
});

describe('contrastWarnings', () => {
  const base = storedDoc().versions[0] as StoryboardVersion;
  const run = { at: 'x', attempts: 1, faults: 0, costUsd: null, seconds: 1 };

  it('lists what the version kept, and nothing for a version without them', () => {
    expect(contrastWarnings({ ...base, input: { ...base.input, run: { ...run, warnings: ['house: a warning'] } } })).toEqual(['house: a warning']);
    expect(contrastWarnings({ ...base, input: { ...base.input, run } })).toEqual([]);
    expect(contrastWarnings({ ...base, input: { ...base.input, run: undefined } })).toEqual([]);
  });
});
