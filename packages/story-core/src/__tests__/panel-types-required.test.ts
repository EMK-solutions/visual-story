import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES } from '../fixtures/key-frames';
import { assembleFreeScene } from '../free/assemble';
import { assembleFreeStory } from '../free/story';
import { assembleKeyFrames } from '../key-frames/assemble';
import type { Project } from '../types';

/** TM P8.7, D2: every panel of a spec v3 answer names its type; mixed mode and the storyboard studio read a missing one as `generic`. */

type Json = Record<string, unknown>;

const MISSING = (id: string) => `Panel "${id}" needs a "type": card, tile, bar, note, badge or generic. Pick what it is (the guide's table of panel types).`;
const segments = [{ id: 's1', text: 'Two teams.' }];

/** A panel 400 × 420 with an icon and a name; `type` only when given. */
const panel = (id: string, type?: string): Json => ({
  id,
  tone: 'primary',
  content: {
    kind: 'panel',
    ...(type === undefined ? {} : { type }),
    width: 400,
    height: 420,
    paper: 'dark',
    children: [
      { id: `${id}-icon`, content: { kind: 'icon', icon: 'lucide:users', shape: 'circle' }, box: { x: 110, y: 40, width: 180, height: 180 } },
      { id: `${id}-name`, content: { kind: 'text', text: 'Team', style: 'title', align: 'center' }, box: { x: 20, y: 250, width: 360, height: 100 } },
    ],
  },
});

const picture = (ids: readonly string[]): Json => ({ id: 'p1', title: 'Teams', kind: 'key', states: {}, areas: { template: 'main' }, contents: { main: { arrange: 'row', ids: [...ids] } } });
const beats = [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }];

/** A spec v3 answer of one picture. */
const answer = (elements: Json[], extra: Json = {}): Json => ({
  elements,
  snapshots: [picture(elements.map((element) => String(element.id)))],
  scenes: [{ id: 'main', title: 'Teams', beats }],
  transitions: [],
  ...extra,
});

const boxOf = (project: Project | null, id: string) => project?.story.snapshots[0]?.states[id];

describe('the type of a panel in spec v3 (TM P8.7)', () => {
  it('is required: a panel without one gives no project and the missing fault', () => {
    const { project, faults } = assembleFreeStory(answer([panel('a')]), segments, 'story');
    expect(project).toBeNull();
    expect(faults).toContain(MISSING('a'));
  });

  it('must be a known type', () => {
    const { project, faults } = assembleFreeStory(answer([panel('a', 'box')]), segments, 'story');
    expect(project).toBeNull();
    expect(faults).toContain('Panel "a": "type" "box" is not a panel type; the types are card, tile, bar, note, badge and generic.');
  });

  it('is needed by a preset panel too', () => {
    const figure = { id: 'f', content: { kind: 'panel', preset: 'figure', value: 7, label: 'Days' } };
    const { project, faults } = assembleFreeStory(answer([figure]), segments, 'story');
    expect(project).toBeNull();
    expect(faults).toContain(MISSING('f'));
  });

  it('is written once on a template, and every user has it', () => {
    const templates = { team: panel('team', 'tile') };
    const users = [{ id: 'a', use: 'team' }, { id: 'b', use: 'team' }];
    const { project, faults } = assembleFreeStory(answer(users, { templates }), segments, 'story');
    expect(faults).toEqual([]);
    // A tile keeps its shape in a spread row, where a card or a generic panel would fill its cell.
    for (const id of ['a', 'b']) expect((boxOf(project, id)?.width ?? 0) / (boxOf(project, id)?.height ?? 1)).toBeCloseTo(400 / 420, 9);
  });
});

describe('a panel without a type outside spec v3 (TM P8.7)', () => {
  it('is generic in mixed mode', () => {
    const scene = { title: 'Teams', elements: [panel('a'), panel('b')], snapshots: [picture(['a', 'b'])], beats, transitions: [] };
    const untyped = assembleFreeScene(scene, segments, 'scene');
    const generic = assembleFreeScene({ ...scene, elements: [panel('a', 'generic'), panel('b', 'generic')] }, segments, 'scene');
    expect(untyped.faults).toEqual([]);
    expect(boxOf(untyped.project, 'a')).toEqual(boxOf(generic.project, 'a'));
  });

  it('is generic in the storyboard studio, whose fixtures stay as they are', () => {
    const { parcel } = KEY_FRAMES_FIXTURES;
    const written = parcel.answer;
    const snapshots = (written.snapshots as Json[]).map((snapshot) => (snapshot.id === 'p1' ? { ...snapshot, contents: { header: { ids: ['title'] }, main: { arrange: 'row', ids: ['warehouse', 'team'] } } } : snapshot));
    const withPanel = { ...written, elements: [...(written.elements as Json[]), panel('team')], snapshots };
    const { project, faults } = assembleKeyFrames(withPanel, parcel.segments, 'parcel');
    expect(project).not.toBeNull();
    expect(faults.filter((fault) => fault.startsWith('Panel "'))).toEqual([]);
  });
});
