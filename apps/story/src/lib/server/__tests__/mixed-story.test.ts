import { describe, expect, it } from 'vitest';
import { parseStoryboardSpec, spokenSegments, stateAt, storyLines, toNarrationDraft } from '@visual-flow/story-core';
import { assembleMixedProject, authorSceneFaults, sceneNumbers } from '../mixed-story';
import { renamed } from '../mixed-join';

const SPEC = `# Our Food Bank Story
Style: warm · Length: 30 s

## The story over time
### Key snapshot: our story
- layout: center
- items: Our story
- look: text · size: hero
- say: Our story.
### Key snapshot: food bank timeline
- layout: timeline
- items: Church basement — 1999, First warehouse — 2006, Mobile pantry van — 2014
- reveal: one by one · lines: yes
- say:
  - We opened in a church basement in 1999.
  - In 2006, we had our first warehouse.
  - In 2014, our mobile pantry van hit the road.
`;

const parsed = parseStoryboardSpec(SPEC);
if (!parsed.ok) throw new Error(parsed.issues.join('; '));
const spec = parsed.spec;
const layoutScene = toNarrationDraft(spec).scenes[0];
const texts = spokenSegments(spec);
const closing = 'Thank you for being part of it.';
const segments = [...texts, closing].map((text, index) => ({ id: `s${index + 1}`, text }));
const last = segments.length;

/** A free scene that speaks the last segment with one big drawing. */
const freeScene = {
  title: 'Thanks',
  mode: 'free',
  elements: [
    { id: 'heart', content: { kind: 'drawing', width: 400, height: 300, parts: [{ tag: 'circle', attrs: { cx: 200, cy: 150, r: 120, fill: '#f43f5e' } }] } },
    { id: 'thanks', content: { kind: 'text', text: 'Thank you', style: 'title', align: 'center' } },
  ],
  snapshots: [
    {
      id: 'p1',
      title: 'Thanks',
      kind: 'key',
      camera: { x: 0, y: 0, width: 1920, height: 1080 },
      states: { heart: { x: 560, y: 120, width: 800, height: 600, opacity: 1 }, thanks: { x: 360, y: 760, width: 1200, height: 200, opacity: 1 } },
    },
  ],
  beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: `s${last}` }],
  transitions: [],
};

const answer = { title: 'Food bank', scenes: [{ ...layoutScene, mode: 'layouts' }, freeScene] };

describe('sceneNumbers', () => {
  it('reads the say lists of a layouts scene and the segment ids of a free scene', () => {
    expect(sceneNumbers({ mode: 'layouts', snapshots: [{ say: [[1], [2, 3]] }] })).toEqual([1, 2, 3]);
    expect(sceneNumbers({ mode: 'free', beats: [{ speechSegmentId: 's4', moreSegmentIds: ['s5'] }] })).toEqual([4, 5]);
  });
});

describe('renamed', () => {
  it('renames ids, references and the keys of id-keyed records, never other words', () => {
    const value = { id: 'a', style: 'a', parentId: 'a', triggerIds: ['a', 'x'], states: { a: { x: 1 } }, text: 'a' };
    const out = renamed(value, (id) => (id === 'a' ? 'm1-a' : id));
    expect(out).toEqual({ id: 'm1-a', style: 'a', parentId: 'm1-a', triggerIds: ['m1-a', 'x'], states: { 'm1-a': { x: 1 } }, text: 'a' });
  });
});

describe('renamed and the link to a template (TT P3.fix)', () => {
  it('passes a template link through unchanged: its id names a template, not an element', () => {
    const value = { id: 'a', template: { id: 'a', part: 'a' }, content: { kind: 'panel' } };
    expect(renamed(value, (id) => (id === 'a' ? 'm1-a' : id))).toEqual({ id: 'm1-a', template: { id: 'a', part: 'a' }, content: { kind: 'panel' } });
  });
});

describe('assembleMixedProject', () => {
  it('joins a layouts scene and a free scene into one story that speaks the script in order', () => {
    const assembled = assembleMixedProject(answer, segments, 'mixed-test');
    expect(assembled.faults).toEqual([]);
    expect(assembled.parts.map((part) => [part.mode, part.first, part.last])).toEqual([
      ['layouts', 1, last - 1],
      ['free', last, last],
    ]);
    const project = assembled.project;
    if (!project) throw new Error('no project');
    const spoken = storyLines(project)
      .map(({ text }) => text)
      .filter((text) => text.trim() !== '');
    expect(spoken).toEqual(segments.map(({ text }) => text));
    expect(project.story.transitions.some((each) => each.id === 'scene-move-1')).toBe(true);
  });

  it('puts the free scene to the right of the layouts scene', () => {
    const project = assembleMixedProject(answer, segments, 'mixed-test').project;
    if (!project) throw new Error('no project');
    const heart = project.story.snapshots.find((each) => each.id === 'm2-p1');
    const firstCamera = project.story.snapshots[0]?.camera;
    expect(heart?.camera?.x).toBeGreaterThan((firstCamera?.x ?? 0) + (firstCamera?.width ?? 0));
    expect(() => stateAt(project, 1)).not.toThrow();
  });

  it('moves the points of a path with its scene, so the line stays on the picture', () => {
    const route = { id: 'route', content: { kind: 'path', points: [{ x: 400, y: 500 }, { x: 1500, y: 500 }] } };
    const withRoute = {
      ...freeScene,
      elements: [...freeScene.elements, route],
      snapshots: [{ ...freeScene.snapshots[0], states: { ...freeScene.snapshots[0].states, route: { x: 0, y: 0, width: 1, height: 1, opacity: 1 } } }],
    };
    const project = assembleMixedProject({ scenes: [{ ...layoutScene, mode: 'layouts' }, withRoute] }, segments, 'mixed-route').project;
    if (!project) throw new Error('no project');
    const dx = project.story.snapshots.find((each) => each.id === 'm2-p1')?.camera?.x ?? 0;
    expect(dx).toBeGreaterThan(0);
    const content = project.story.elements.find((each) => each.id === 'm2-route')?.content;
    expect(content?.kind === 'path' ? content.points : []).toEqual([{ x: 400 + dx, y: 500 }, { x: 1500 + dx, y: 500 }]);
  });

  it('joins a free scene whose picture has areas: area ids get the prefix, area boxes move with the scene', () => {
    const icon = (id: string, name: string) => ({ id, content: { kind: 'icon', icon: `lucide:${name}`, shape: 'circle' } });
    const areaScene = {
      title: 'Plan',
      mode: 'free',
      elements: [{ id: 'title', content: { kind: 'text', text: 'The plan for spring' } }, icon('a', 'star'), icon('b', 'users'), icon('c', 'rocket')],
      snapshots: [{ id: 'p1', title: 'p1', kind: 'key', states: {}, areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { arrange: 'row', ids: ['a', 'b', 'c'] } } }],
      beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: `s${last}` }],
      transitions: [],
    };
    const assembled = assembleMixedProject({ scenes: [{ ...layoutScene, mode: 'layouts' }, areaScene] }, segments, 'mixed-areas');
    expect(assembled.faults).toEqual([]);
    const project = assembled.project;
    if (!project) throw new Error('no project');
    const picture = project.story.snapshots.find((each) => each.id === 'm2-p1');
    const areas = picture?.areas ?? [];
    expect(areas.find((area) => area.name === 'header')?.ids).toEqual(['m2-title']);
    expect(areas.find((area) => area.name === 'main')?.ids).toEqual(['m2-a', 'm2-b', 'm2-c']);
    const dx = picture?.camera?.x ?? 0;
    expect(dx).toBeGreaterThan(0);
    for (const area of areas) {
      for (const id of area.ids ?? []) {
        const box = picture?.states[id];
        expect(box?.x).toBeGreaterThanOrEqual(area.box.x - 1);
        expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(area.box.x + area.box.width + 1);
      }
    }
    expect(areas.find((area) => area.name === 'header')?.box.x).toBeCloseTo(dx + 80, 6);
  });

  it('asks for the segments in order when a scene skips some', () => {
    const skipping = { scenes: [{ ...layoutScene, mode: 'layouts' }, { ...freeScene, beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: `s${last + 1}` }] }] };
    const { faults, project } = assembleMixedProject(skipping, segments, 'x');
    expect(project).toBeNull();
    expect(faults.join(' ')).toMatch(/segment/);
  });

  it('names the scene and its mode with the faults of a free scene', () => {
    const broken = { scenes: [{ ...layoutScene, mode: 'layouts' }, { ...freeScene, snapshots: [] }] };
    const { faults } = assembleMixedProject(broken, segments, 'x');
    expect(faults[0]).toMatch(/^Scene 2 "Thanks" \(free\):/);
  });

  it('refuses an answer without scenes or with an unknown mode', () => {
    expect(assembleMixedProject({}, segments, 'x').faults[0]).toMatch(/scenes/);
    expect(assembleMixedProject({ scenes: [{ mode: 'slides' }] }, segments, 'x').faults[0]).toMatch(/mode/);
  });
});

describe('authorSceneFaults', () => {
  const scenes = [{ title: 'October', first: 1, last: 3 }, { title: 'November', first: 4, last: 5 }];

  it('passes an answer with the scenes of the author', () => {
    expect(authorSceneFaults([[1, 3], [4, 5]], scenes)).toEqual([]);
    expect(authorSceneFaults([[1, 5]], [])).toEqual([]);
  });

  it('asks for the scenes of the author when there are more or other ones', () => {
    expect(authorSceneFaults([[1, 2], [3, 5]], scenes)).toEqual(['Scene 1 must speak the segments of the author\'s scene "October": s1 to s3.', 'Scene 2 must speak the segments of the author\'s scene "November": s4 to s5.']);
    expect(authorSceneFaults([[1, 1], [2, 3], [4, 5]], scenes)[0]).toContain('The author gave 2 scenes and the answer has 3');
  });
});
