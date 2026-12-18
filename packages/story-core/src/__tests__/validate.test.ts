import { describe, expect, it } from 'vitest';
import * as core from '../index';
import { loadProject, migrateProject, parseProject, ProjectValidationError } from '../load';
import { DEMO_FRAME, SCHEMA_VERSION, type Project } from '../types';
import { validateProject } from '../validate';

function project(overrides: Partial<Project['story']> = {}, extra: Partial<Project> = {}): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: {
      segments: [
        { id: 'seg-a', text: 'First.' },
        { id: 'seg-b', text: 'Second.', durationSeconds: 2 },
      ],
    },
    story: {
      id: 'tiny',
      elements: [
        { id: 'dot', content: { kind: 'shape', shape: 'circle' }, tone: 'accent' },
        { id: 'logo', content: { kind: 'icon', icon: 'lucide:users' } },
      ],
      snapshots: [
        { id: 'a', title: 'A', states: { dot: { x: 0, y: 0, width: 10, height: 10, opacity: 1 } } },
        { id: 'b', title: 'B', kind: 'interim', states: { dot: { x: 50, y: 0, width: 10, height: 10, opacity: 1 } } },
      ],
      sceneIds: ['s1'],
      scenes: {
        s1: {
          id: 's1',
          title: 'Only',
          beats: [
            { id: 'b1', snapshotId: 'a', speechSegmentId: 'seg-a' },
            { id: 'b2', snapshotId: 'b', speechSegmentId: 'seg-b' },
          ],
        },
      },
      transitions: [{ id: 't1', fromSnapshotId: 'a', toSnapshotId: 'b', durationSeconds: 1 }],
      ...overrides,
    },
    ...extra,
  };
}

function issuesOf(value: unknown): string[] {
  const result = validateProject(value);
  return result.ok ? [] : result.issues;
}

describe('validateProject', () => {
  it('accepts a small v2 project with a shape, a tone and a Lucide icon', () => {
    expect(issuesOf(project())).toEqual([]);
  });

  it('accepts every demo fixture the package exports', () => {
    const fixtures = Object.entries(core).filter(
      ([name, value]) => typeof value === 'function' && /Story$/.test(name) && value.length === 0,
    );
    expect(fixtures.length).toBeGreaterThan(10);
    for (const [name, create] of fixtures) {
      const result = validateProject((create as () => Project)());
      expect(result.ok ? [] : [name, ...result.issues]).toEqual([]);
    }
  });

  it('names dangling references and repeated ids', () => {
    const issues = issuesOf(
      project({
        elements: [
          { id: 'dot', content: { kind: 'shape', shape: 'circle' } },
          { id: 'dot', content: { kind: 'connector', fromId: 'dot', toId: 'ghost' } },
        ],
        scenes: { s1: { id: 's1', beats: [{ id: 'b1', snapshotId: 'nope', speechSegmentId: 'seg-x' }] } },
      }),
    );
    expect(issues).toEqual(
      expect.arrayContaining([
        'element id "dot" is repeated',
        'element "dot": connector end "ghost" is not an element',
        'beat "b1": unknown snapshot "nope"',
        'beat "b1": unknown speech segment "seg-x"',
      ]),
    );
  });

  it('requires a custom icon to be drawn in assets', () => {
    const missing = project({
      elements: [
        { id: 'dot', content: { kind: 'shape', shape: 'circle' } },
        { id: 'x', content: { kind: 'icon', icon: 'custom:slide-cut' } },
      ],
    });
    expect(issuesOf(missing)).toEqual(['element "x": custom icon "slide-cut" is not in assets.icons']);
    const drawn = { ...missing, assets: { icons: { 'slide-cut': { viewBox: '0 0 24 24', paths: ['M4 4h16'] } } } };
    expect(issuesOf(drawn)).toEqual([]);
  });

  it('reports a missing move between two beats', () => {
    expect(issuesOf(project({ transitions: [] }))).toEqual(['timeline: No transition from "a" to "b"']);
  });

  it('rejects an unknown tone and a negative duration', () => {
    const bad = project({ elements: [{ id: 'dot', content: { kind: 'plate' }, tone: 'pink' as never }] });
    bad.speech.segments[1] = { id: 'seg-b', text: '', durationSeconds: -1 };
    const issues = issuesOf(bad);
    expect(issues.some((issue) => issue.startsWith('story.elements.0.tone'))).toBe(true);
    expect(issues.some((issue) => issue.startsWith('speech.segments.1.durationSeconds'))).toBe(true);
  });
});

describe('validateProject: theme.font', () => {
  it('accepts a catalogue id', () => {
    expect(issuesOf(project({}, { theme: { palette: {}, font: 'lora' } }))).toEqual([]);
  });

  it('accepts an unknown id, which draws in Inter', () => {
    const value = project({}, { theme: { palette: {}, font: 'comic-sans' } });
    expect(issuesOf(value)).toEqual([]);
    expect(core.fontOf(value.theme).id).toBe('inter');
  });

  it('rejects a font that is not a string', () => {
    const issues = issuesOf({ ...project(), theme: { palette: {}, font: 42 } });
    expect(issues.some((issue) => issue.startsWith('theme.font:'))).toBe(true);
  });
});

describe('loadProject', () => {
  it('round-trips a v2 project', () => {
    const value = project();
    expect(loadProject(JSON.stringify(value))).toEqual(value);
  });

  it('throws every issue at once', () => {
    expect(() => parseProject(project({ transitions: [] }))).toThrow(ProjectValidationError);
  });

  it('migrates v1 by lifting an interim beat onto its snapshot', () => {
    const v1 = {
      ...project(),
      schemaVersion: 1,
      story: {
        ...project().story,
        snapshots: project().story.snapshots.map(({ kind: _kind, ...rest }) => rest),
        scenes: {
          s1: {
            id: 's1',
            beats: [
              { id: 'b1', snapshotId: 'a', speechSegmentId: 'seg-a' },
              { id: 'b2', snapshotId: 'b', speechSegmentId: 'seg-b', kind: 'interim' },
            ],
          },
        },
      },
    };
    const loaded = parseProject(v1);
    expect(loaded.schemaVersion).toBe(SCHEMA_VERSION);
    expect(loaded.story.snapshots.map((snapshot) => snapshot.kind ?? 'key')).toEqual(['key', 'interim']);
    expect(JSON.stringify(loaded.story.scenes)).not.toContain('"kind"');
  });

  it('leaves a snapshot key when one of its beats was key', () => {
    const v1 = {
      schemaVersion: 1,
      story: {
        snapshots: [{ id: 'a' }],
        scenes: { s: { beats: [{ snapshotId: 'a', kind: 'interim' }, { snapshotId: 'a' }] } },
      },
    };
    const migrated = migrateProject(v1) as { story: { snapshots: Array<{ kind?: string }> } };
    expect(migrated.story.snapshots[0]?.kind).toBeUndefined();
  });
});

describe('validateProject: nested elements', () => {
  const box = { x: 0, y: 0, width: 10, height: 10, opacity: 1 };
  const issuesOf = (overrides: Partial<Project['story']>): string[] => {
    const result = validateProject(project(overrides));
    return result.ok ? [] : result.issues;
  };
  const snapshots = (states: Project['story']['snapshots'][number]['states']): Project['story']['snapshots'] => [
    { id: 'a', title: 'A', states },
    { id: 'b', title: 'B', states },
  ];

  it('accepts a group with a title child and an attached child', () => {
    const elements: Project['story']['elements'] = [
      { id: 'box', content: { kind: 'group', titleId: 'name', layout: 'row' } },
      { id: 'name', parentId: 'box', content: { kind: 'text', text: 'Frontend' } },
      { id: 'dot', parentId: 'box', content: { kind: 'shape', shape: 'circle' } },
    ];
    expect(issuesOf({ elements, snapshots: snapshots({ box, name: box, dot: box }) })).toEqual([]);
  });

  it('reports a missing parent, a parent that cannot hold children, and a stroke child', () => {
    expect(issuesOf({ elements: [{ id: 'dot', parentId: 'nope', content: { kind: 'shape', shape: 'circle' } }] })).toContain(
      'element "dot": unknown parent "nope"',
    );
    const elements: Project['story']['elements'] = [
      { id: 'logo', content: { kind: 'icon', icon: 'lucide:users' } },
      { id: 'dot', parentId: 'logo', content: { kind: 'shape', shape: 'circle' } },
      { id: 'box', content: { kind: 'group' } },
      { id: 'line', parentId: 'box', content: { kind: 'connector', fromId: 'logo', toId: 'dot' } },
    ];
    const issues = issuesOf({ elements });
    expect(issues).toContain('element "dot": parent "logo" is a "icon", which cannot hold children');
    expect(issues).toContain('element "line": a connector cannot be a child');
  });

  it('reports a cycle', () => {
    const elements: Project['story']['elements'] = [
      { id: 'dot', content: { kind: 'shape', shape: 'circle' } },
      { id: 'one', parentId: 'two', content: { kind: 'group' } },
      { id: 'two', parentId: 'one', content: { kind: 'group' } },
    ];
    expect(issuesOf({ elements }).join('\n')).toMatch(/cycle/);
  });

  it('reports an attached child with no parent state and a title that is not a child', () => {
    const elements: Project['story']['elements'] = [
      { id: 'box', content: { kind: 'group', titleId: 'logo' } },
      { id: 'logo', content: { kind: 'icon', icon: 'lucide:users' } },
      { id: 'dot', parentId: 'box', content: { kind: 'shape', shape: 'circle' } },
    ];
    const issues = issuesOf({ elements, snapshots: snapshots({ dot: box }) });
    expect(issues).toContain('element "box": title "logo" is not a child of this group');
    expect(issues).toContain('snapshot "a": child "dot" is attached but its parent "box" has no state');
  });

  it('accepts the marks of a card, and reports one that is not its child', () => {
    const card = (dotId: string): Project['story']['elements'] => [
      { id: 'box', content: { kind: 'card', variant: 'stop', titleId: 'name', captionId: 'when', numberId: 'no', dotId, flagWidth: 200 } },
      { id: 'name', parentId: 'box', content: { kind: 'text', text: 'Launch' } },
      { id: 'when', parentId: 'box', content: { kind: 'text', text: 'Q1', style: 'caption' } },
      { id: 'no', parentId: 'box', content: { kind: 'chip', text: '1', sizedBy: 'box' } },
      { id: 'dot', parentId: 'box', content: { kind: 'shape', shape: 'circle' } },
      { id: 'logo', content: { kind: 'icon', icon: 'lucide:users' } },
    ];
    expect(issuesOf({ elements: card('dot'), snapshots: snapshots({ box }) })).toEqual([]);
    expect(issuesOf({ elements: card('logo'), snapshots: snapshots({ box }) })).toContain('element "box": dot "logo" is not a child of this card');
  });

  it('keeps a counting number, a bare list and a type size that follows its box', () => {
    const elements: Project['story']['elements'] = [
      { id: 'sum', content: { kind: 'stat', value: 12, label: 'Apps', sizedBy: 'box' } },
      { id: 'rows', content: { kind: 'list', surface: 'none' } },
    ];
    const value = project({ elements, snapshots: snapshots({ sum: { ...box, counting: true }, rows: box }) });
    expect(loadProject(JSON.stringify(value))).toEqual(value);
  });
});

describe('validateProject: a beat with several speech segments', () => {
  const speech: Project['speech'] = {
    segments: [
      { id: 'seg-a', text: 'First.' },
      { id: 'seg-b', text: 'Second.' },
      { id: 'seg-c', text: 'Third.' },
      { id: 'quiet', text: ' ' },
    ],
  };
  const withBeat = (speechSegmentId: string, moreSegmentIds?: string[]): Project =>
    project({ scenes: { s1: { id: 's1', beats: [{ id: 'b', snapshotId: 'a', speechSegmentId, ...(moreSegmentIds ? { moreSegmentIds } : {}) }] } } }, { speech });

  it('accepts further segments, and keeps them', () => {
    const value = withBeat('seg-a', ['seg-b', 'seg-c']);
    expect(validateProject(value)).toEqual({ ok: true, project: value });
    expect(loadProject(JSON.stringify(value))).toEqual(value);
  });

  it('reports an unknown segment', () => {
    expect(issuesOf(withBeat('seg-a', ['seg-b', 'x']))).toEqual(['beat "b": unknown speech segment "x"']);
  });

  it.each([
    ['seg-a', ['seg-b', 'seg-a'], 'seg-a'],
    ['seg-a', ['seg-b', 'seg-b'], 'seg-b'],
  ])('reports a segment that is listed twice: %s, %j', (first, more, repeated) => {
    expect(issuesOf(withBeat(first, more))).toEqual([`beat "b": speech segment "${repeated}" is listed twice`]);
  });

  it.each([
    ['quiet', ['seg-b']],
    ['seg-a', ['quiet']],
  ])('reports a segment without words: %s, %j', (first, more) => {
    expect(issuesOf(withBeat(first, more))).toEqual(['beat "b": speech segment "quiet" has no words; a beat with several segments needs words in each']);
  });

  it('accepts a silent beat with one segment', () => {
    expect(issuesOf(withBeat('quiet'))).toEqual([]);
  });

  it('rejects an empty list', () => {
    expect(issuesOf(withBeat('seg-a', []))).toEqual([expect.stringContaining('moreSegmentIds')]);
  });

  it('lets two beats share a segment', () => {
    const scenes = { s1: { id: 's1', beats: [{ id: 'b1', snapshotId: 'a', speechSegmentId: 'seg-a', moreSegmentIds: ['seg-b'] }, { id: 'b2', snapshotId: 'b', speechSegmentId: 'seg-b' }] } };
    expect(issuesOf(project({ scenes }, { speech }))).toEqual([]);
  });
});
