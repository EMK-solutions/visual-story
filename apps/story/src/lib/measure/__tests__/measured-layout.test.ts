import { describe, expect, it } from 'vitest';
import { assembleFreeStory, wrapText } from '@visual-flow/story-core';
import type { MeasureStyle, Project, TextMeasurer } from '@visual-flow/story-core';
import { frameAreaStory } from '@/components/frame-area-demos';
import { speakerStory } from '@/components/speaker-demos';
import { voiceDemo } from '@/components/voice-demos';
import { readFrameAreaAnswer } from '@/lib/server/frame-areas';
import { answerText, assembleMeasured, layoutSourceOf, textBoxChanges } from '../measured-layout';
import type { LayoutSource } from '../measured-layout';

const collapsed = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Half the font size per character: other widths than the estimate's. */
const fake: TextMeasurer = {
  id: 'fake',
  lineWidth: (text: string, style: MeasureStyle) => Math.ceil(collapsed(text).length * style.size * 0.5 + style.room),
  wrap: (text, style, maxWidth, maxLines) => wrapText(text, style, maxWidth, (line) => line.length * style.size * 0.5, maxLines),
};

async function sourceOf(id: 'fa-agenda' | 'fa-launch-review'): Promise<{ stored: Project; source: LayoutSource }> {
  const stored = frameAreaStory(id);
  const source = layoutSourceOf(stored, await readFrameAreaAnswer(id));
  if (source === null) throw new Error('no source');
  return { stored, source };
}

/** A copy of `project` with `change` applied to the state of `elementId` in `snapshotId`. */
function withState(project: Project, snapshotId: string, elementId: string, change: (state: Project['story']['snapshots'][number]['states'][string]) => object): Project {
  const snapshots = project.story.snapshots.map((snapshot) => {
    const state = snapshot.states[elementId];
    if (snapshot.id !== snapshotId || state === undefined) return snapshot;
    return { ...snapshot, states: { ...snapshot.states, [elementId]: { ...state, ...change(state) } } };
  });
  return { ...project, story: { ...project.story, snapshots } };
}

describe('layoutSourceOf', () => {
  it('takes the segments and id of the stored project, and the answer as it is', async () => {
    const stored = frameAreaStory('fa-agenda');
    const answer = await readFrameAreaAnswer('fa-agenda');
    const source = layoutSourceOf(stored, answer);
    expect(source?.segments).toEqual(stored.speech.segments.map(({ id, text }) => ({ id, text })));
    expect(source?.id).toBe('fa-agenda');
    expect(source?.answer).toBe(answer);
  });

  it('is null without an answer, with a voice or with timed segments', () => {
    const stored = frameAreaStory('fa-agenda');
    expect(layoutSourceOf(stored, undefined)).toBeNull();
    expect(layoutSourceOf(stored, null)).toBeNull();
    expect(layoutSourceOf(voiceDemo('voice-clean-read'), {})).toBeNull();
    const [first, ...rest] = stored.speech.segments;
    const timed: Project = { ...stored, speech: { segments: [{ ...first!, durationSeconds: 2 }, ...rest] } };
    expect(layoutSourceOf(timed, {})).toBeNull();
  });
});

describe('answerText', () => {
  it('joins every string value, depth first, without keys', () => {
    expect(answerText({ a: 'x', b: [1, 'y', { c: 'z' }], d: null, e: true })).toBe('x y z');
    expect(answerText({ Ж: 'a' })).toBe('a');
    expect(answerText('w')).toBe('w');
    expect(answerText(null)).toBe('');
  });
});

describe('textBoxChanges', () => {
  const project = frameAreaStory('fa-launch-review');
  const key = project.story.snapshots.find((snapshot) => (snapshot.kind ?? 'key') === 'key' && Object.keys(snapshot.states).some((id) => project.story.elements.find((e) => e.id === id)?.content.kind === 'text'));
  const textId = Object.keys(key?.states ?? {}).find((id) => project.story.elements.find((e) => e.id === id)?.content.kind === 'text') ?? '';
  const keyId = key?.id ?? '';

  it('finds no change between a layout and itself', () => {
    const changes = textBoxChanges(project, project);
    expect(changes.changed).toBe(0);
    expect(changes.texts).toBeGreaterThan(0);
  });

  it('counts a text whose box changes by half a pixel or more', () => {
    expect(textBoxChanges(project, withState(project, keyId, textId, (state) => ({ width: state.width + 0.4 }))).changed).toBe(0);
    const changes = textBoxChanges(project, withState(project, keyId, textId, (state) => ({ width: state.width + 0.5 })));
    expect(changes.changed).toBe(1);
    expect(changes.ids).toEqual([`${keyId}/${textId}`]);
  });

  it('leaves out other elements and interim snapshots', () => {
    const shapeKey = project.story.snapshots.find((snapshot) => (snapshot.kind ?? 'key') === 'key');
    const isParent = (id: string) => project.story.elements.some((e) => e.parentId === id);
    const other = Object.keys(shapeKey?.states ?? {}).find((id) => !isParent(id) && !['text', 'lane', 'stat'].includes(project.story.elements.find((e) => e.id === id)?.content.kind ?? ''));
    expect(other).toBeDefined();
    expect(textBoxChanges(project, withState(project, shapeKey?.id ?? '', other ?? '', (state) => ({ x: state.x + 10 }))).changed).toBe(0);
    const asInterim: Project = { ...project, story: { ...project.story, snapshots: project.story.snapshots.map((snapshot) => (snapshot.id === keyId ? { ...snapshot, kind: 'interim' as const } : snapshot)) } };
    expect(textBoxChanges(asInterim, withState(asInterim, keyId, textId, (state) => ({ width: state.width + 10 }))).changed).toBe(0);
  });

  it('counts the stats of a story with its texts and lanes', () => {
    const quarterly = frameAreaStory('fa-quarterly-results');
    const kindOf = (id: string) => quarterly.story.elements.find((e) => e.id === id)?.content.kind;
    const keys = quarterly.story.snapshots.filter((snapshot) => (snapshot.kind ?? 'key') === 'key');
    const textsAndLanes = keys.reduce((count, snapshot) => count + Object.keys(snapshot.states).filter((id) => kindOf(id) === 'text' || kindOf(id) === 'lane').length, 0);
    expect(textBoxChanges(quarterly, quarterly).texts).toBeGreaterThan(textsAndLanes);
    const statKey = keys.find((snapshot) => Object.keys(snapshot.states).some((id) => kindOf(id) === 'stat'));
    const statId = Object.keys(statKey?.states ?? {}).find((id) => kindOf(id) === 'stat') ?? '';
    const changes = textBoxChanges(quarterly, withState(quarterly, statKey?.id ?? '', statId, (state) => ({ width: state.width + 0.5 })));
    expect(changes.changed).toBe(1);
    expect(changes.ids).toEqual([`${statKey?.id}/${statId}`]);
  });

  it('counts every text of a key snapshot missing in the other layout', () => {
    const without: Project = { ...project, story: { ...project.story, snapshots: project.story.snapshots.filter((snapshot) => snapshot.id !== keyId) } };
    const changes = textBoxChanges(project, without);
    expect(changes.changed).toBeGreaterThan(0);
    expect(changes.ids.every((id) => id.startsWith(`${keyId}/`))).toBe(true);
  });
});

describe('assembleMeasured', () => {
  it('lays the launch review out again with other widths: the panel names change', async () => {
    const { stored, source } = await sourceOf('fa-launch-review');
    const layout = assembleMeasured(source, stored, fake, 'inter');
    expect(layout.status).toBe('ready');
    if (layout.status !== 'ready') return;
    expect(layout.boxes.changed).toBeGreaterThanOrEqual(1);
    expect(layout.boxes.ids).toContain('p2/audience--name');
  });

  it('keeps every box of the agenda, and draws in the font it was laid out in', async () => {
    const { stored, source } = await sourceOf('fa-agenda');
    const inter = assembleMeasured(source, stored, fake, 'inter');
    expect(inter.status === 'ready' && inter.measurer).toBe(fake);
    expect(inter.status === 'ready' && inter.boxes.changed).toBe(0);
    const lora = assembleMeasured(source, stored, fake, 'lora');
    expect(lora.status === 'ready' && lora.project.theme?.font).toBe('lora');
  });

  it('keeps the shape and the theme of a vertical story with a speaker, which its answer does not say', async () => {
    const stored = speakerStory('speaker-vertical');
    const source = layoutSourceOf(stored, await readFrameAreaAnswer('speaker-vertical'));
    expect(source?.theme).toBe('sunset');
    expect(stored.frame).toMatchObject({ designWidth: 1080, designHeight: 1920 });
    const layout = assembleMeasured(source!, stored, fake, 'inter');
    expect(layout.status === 'ready' && layout.project.frame).toEqual(stored.frame);
    expect(layout.status === 'ready' && layout.project.theme).toEqual({ ...stored.theme, font: 'inter' });
  });

  it('lays a story without a preset out as before: no theme in its source, the plain assembly', async () => {
    const { stored, source } = await sourceOf('fa-launch-review');
    expect(source).not.toHaveProperty('theme');
    const layout = assembleMeasured(source, stored, fake, 'inter');
    expect(layout.status === 'ready' && layout.project).toEqual(assembleFreeStory(source.answer, source.segments, source.id, { measurer: fake, font: 'inter' }).project);
  });

  it('fails with the faults of the assembly for an answer that does not assemble', async () => {
    const { stored, source } = await sourceOf('fa-agenda');
    const layout = assembleMeasured({ ...source, answer: {} }, stored, fake, 'inter');
    const expected = assembleFreeStory({}, source.segments, source.id).faults;
    expect(expected.length).toBeGreaterThan(0);
    expect(layout).toMatchObject({ status: 'failed', faults: expected });
    expect(layout.ms).toBeGreaterThanOrEqual(0);
  });

  it('fails, naming the error, when the measurer throws', async () => {
    const { stored, source } = await sourceOf('fa-agenda');
    const throwing: TextMeasurer = { ...fake, lineWidth: () => { throw new Error('boom'); } };
    expect(assembleMeasured(source, stored, throwing, 'inter')).toMatchObject({ status: 'failed', faults: ['The layout could not be made here: boom'] });
  });
});
