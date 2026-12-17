import { describe, expect, it } from 'vitest';
import { compileStoryboardSpec, describeMotionIssue, motionIssues, parseStoryboardSpec, silences } from '../index';
import { DEMO_FRAME, SCHEMA_VERSION, type Element, type ElementState, type Project } from '../types';

function compiled(text: string): Project {
  const parsed = parseStoryboardSpec(text);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  const result = compileStoryboardSpec(parsed.spec);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.project;
}

const SWAP = `# T
## S
### Key snapshot: one
- layout: row
- items: Support [Chat], Sales [Leads]
- say:
  - Support and chat.
  - Sales and leads.
### Key snapshot: two
- layout: row
- items: Sales [Leads], Support [Chat]
- say: Now the other way round.
`;

const ZOOM = `# T
## S
### Key snapshot: teams
- layout: row
- items: Support, Sales
- reveal: together
- say: Two teams.
### Key snapshot: support
- via: zoom into Support
- layout: row
- items: Chat, Tickets
- reveal: together
- say: Support takes chat and tickets.
`;

const box = (x: number, y: number, opacity = 1, size = 200): ElementState => ({ x, y, width: size, height: size, opacity });
const icon = (id: string, parentId?: string): Element => ({ id, content: { kind: 'icon', icon: 'lucide:box' }, ...(parentId ? { parentId } : {}) });

/** Two stills joined by one move of two seconds, each held for two seconds. */
function twoStills(elements: Element[], first: Record<string, ElementState>, second: Record<string, ElementState>): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: [{ id: 's1', text: 'One.', durationSeconds: 2 }, { id: 's2', text: 'Two.', durationSeconds: 2 }] },
    story: {
      id: 'story',
      elements,
      snapshots: [
        { id: 'a', title: 'A', states: first },
        { id: 'b', title: 'B', states: second },
      ],
      sceneIds: ['sc'],
      scenes: { sc: { id: 'sc', beats: [{ id: 'b1', snapshotId: 'a', speechSegmentId: 's1' }, { id: 'b2', snapshotId: 'b', speechSegmentId: 's2' }] } },
      transitions: [{ id: 't', fromSnapshotId: 'a', toSnapshotId: 'b', durationSeconds: 2 }],
    },
  };
}

describe('motionIssues', () => {
  it('reports two boxes that swap sides as one crossing', () => {
    const project = twoStills([icon('a'), icon('b')], { a: box(100, 100), b: box(900, 100) }, { a: box(900, 100), b: box(100, 100) });
    const crossings = motionIssues(project).filter((issue) => issue.kind === 'crossing');
    expect(crossings).toHaveLength(1);
    expect(crossings[0]?.overlap).toBeGreaterThan(0.25);
    expect(describeMotionIssue(project, crossings[0]!)).toMatch(/^crossing .+ × .+ \d+% at \d+\.\d s$/);
  });

  it('reports two items of a box that cross once they stand by themselves', () => {
    const group: Element = { id: 'box', content: { kind: 'group', titleId: 'name' } };
    const children = [icon('a', 'box'), icon('b', 'box')];
    const project = twoStills([group, { id: 'name', parentId: 'box', content: { kind: 'text', text: 'Box' } }, ...children], { a: { ...box(100, 100), detached: true }, b: { ...box(900, 100), detached: true } }, { a: { ...box(900, 100), detached: true }, b: { ...box(100, 100), detached: true } });
    expect(motionIssues(project).filter((issue) => issue.kind === 'crossing').map(({ elements }) => elements)).toEqual([['a', 'b']]);
  });

  it('finds nothing in a spec whose boxes swap sides: one fades and the other moves', () => {
    expect(motionIssues(compiled(SWAP))).toEqual([]);
  });

  it('leaves alone the items of a ring, which come out of their hub', () => {
    expect(motionIssues(compiled('# T\n## S\n### Key snapshot: ring\n- layout: ring\n- main: Platform (layers)\n- items: Slack, Drive, Stripe, Teams\n- say:\n  - One.\n  - Two.\n  - Three.\n  - Four.\n'))).toEqual([]);
  });

  it('finds nothing in a zoom that carries its title', () => {
    expect(motionIssues(compiled(ZOOM)).filter((issue) => issue.kind === 'crossing')).toEqual([]);
  });

  it('leaves alone cards that overlap in the still before and after', () => {
    const elements = [icon('a'), icon('b')];
    const first = { a: box(100, 100), b: box(200, 100) };
    const second = { a: box(150, 300), b: box(250, 300) };
    expect(motionIssues(twoStills(elements, first, second))).toEqual([]);
  });

  it('leaves alone a child over its own parent', () => {
    const elements = [icon('a'), icon('part', 'a')];
    const first = { a: box(100, 100), part: { ...box(110, 110, 1, 50), detached: true } };
    const second = { a: box(600, 100), part: { ...box(610, 110, 1, 50), detached: true } };
    expect(motionIssues(twoStills(elements, first, second))).toEqual([]);
  });

  it('leaves alone a nearly transparent element', () => {
    const elements = [icon('a'), icon('b')];
    const first = { a: box(100, 100), b: box(900, 100, 0.2) };
    const second = { a: box(900, 100), b: box(100, 100, 0.2) };
    expect(motionIssues(twoStills(elements, first, second)).filter((issue) => issue.kind === 'crossing')).toEqual([]);
  });

  it('does not call a fade between two pictures empty', () => {
    const elements = [icon('a'), icon('b')];
    expect(motionIssues(twoStills(elements, { a: box(100, 100) }, { b: box(100, 100) })).filter((issue) => issue.kind === 'empty')).toEqual([]);
  });

  it('reports a blank view in the middle of a move', () => {
    const elements = [icon('a'), icon('b')];
    const project = twoStills(elements, { a: box(100, 100) }, { b: box(100, 100) });
    const timing = { a: { start: 0, end: 0.4 }, b: { start: 0.6, end: 1 } };
    const [move] = project.story.transitions;
    const slow: Project = { ...project, story: { ...project.story, transitions: move ? [{ ...move, timing }] : [] } };
    expect(motionIssues(slow).some((issue) => issue.kind === 'empty')).toBe(true);
  });
});

describe('motionIssues with an element anchored to the view', () => {
  const header: Element = { id: 'header', anchor: 'view', content: { kind: 'text', text: 'Header', style: 'title' } };
  const wide = (x: number, y: number): ElementState => ({ x, y, width: 800, height: 200, opacity: 1 });
  /** The camera moves down by 1000 while the header stands still on screen at the top; `world` is the other element's two ends. */
  function underHeader(anchored: Element, world: [ElementState, ElementState]): Project {
    const project = twoStills([anchored, icon('w')], { header: wide(100, 100), w: world[0] }, { header: wide(100, 1100), w: world[1] });
    const [, second] = project.story.snapshots;
    const snapshots = second ? [project.story.snapshots[0]!, { ...second, camera: { x: 0, y: 1000, width: 1920, height: 1080 } }] : [];
    return { ...project, story: { ...project.story, snapshots } };
  }
  const crossings = (project: Project) => motionIssues(project).filter((issue) => issue.kind === 'crossing').map(({ elements }) => [...elements].sort());

  it('does not count a world element that passes under it only because the camera moves', () => {
    expect(crossings(underHeader(header, [box(100, 700), box(100, 700)]))).toEqual([]);
  });

  it('counts the same pass when the element on top is not anchored', () => {
    const { anchor: _anchor, ...plain } = header;
    expect(crossings(underHeader(plain, [box(100, 700), box(100, 700)]))).not.toEqual([]);
  });

  it('counts a world element that itself moves through it', () => {
    const project = twoStills([header, icon('w')], { header: wide(100, 100), w: box(100, 700) }, { header: wide(100, 100), w: box(100, -500) });
    expect(crossings(project)).toEqual([['header', 'w']]);
  });

  it('counts an anchored element that moves on screen through a still world element, without a camera move', () => {
    const goal: Element = { ...header, id: 'goal' };
    const project = twoStills([goal, icon('w')], { goal: wide(100, 100), w: box(400, 450) }, { goal: wide(100, 800), w: box(400, 450) });
    expect(crossings(project)).toEqual([['goal', 'w']]);
  });

  it('counts an anchored element that moves on screen through a still world element while the camera moves', () => {
    const goal: Element = { ...header, id: 'goal' };
    // The camera pans right by 200; the goal goes from the top to the bottom of the screen through `w`, which stays in the world.
    const project = twoStills([goal, icon('w')], { goal: wide(100, 100), w: box(400, 450) }, { goal: wide(300, 800), w: box(400, 450) });
    const [first, second] = project.story.snapshots;
    const panned: Project = { ...project, story: { ...project.story, snapshots: [first!, { ...second!, camera: { x: 200, y: 0, width: 1920, height: 1080 } }] } };
    expect(crossings(panned)).toEqual([['goal', 'w']]);
  });
});

describe('silences', () => {
  it('reports the quiet stretch before a picture speaks, over 2.5 s', () => {
    const project = twoStills([icon('a')], { a: box(0, 0) }, { a: box(300, 0) });
    expect(silences(project)).toEqual([]);
    expect(silences(project, 1.5)).toMatchObject([{ snapshotId: 'b', length: 2 }]);
  });
});
