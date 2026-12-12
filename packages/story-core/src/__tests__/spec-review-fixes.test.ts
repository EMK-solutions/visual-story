import { describe, expect, it } from 'vitest';
import { resolveWorldStates } from '../nesting';
import { toDraft, toSpec, type DraftSnapshot } from '../spec-draft';
import { bodyItems, formatStoryboardSpec, parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { keptIssues, reviseStoryboardSpec, unchangedKeySnapshots, type KeySnapshotRef, type RevisionNote } from '../verbs/revise-spec';

const TOGETHER = 'reveal: together\nsay: Hi.';
const read = (text: string): StoryboardSpec => {
  const parsed = parseStoryboardSpec(text);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
};
/** One scene; each string is a key snapshot: its fields, one per line. A first line `# name` names it. */
const specOf = (...snapshots: string[]): StoryboardSpec =>
  read(`# T\n## S\n${snapshots.map((text) => {
    const [first = '', ...rest] = text.split('\n');
    const fields = first.startsWith('# ') ? rest : [first, ...rest];
    return `### Key snapshot${first.startsWith('# ') ? `: ${first.slice(2)}` : ''}\n${fields.map((line) => (line.startsWith('  ') ? line : `- ${line}`)).join('\n')}`;
  }).join('\n')}`);

/** The key snapshots of a spec that compiles: what shows in each, by id. */
function shown(spec: StoryboardSpec) {
  const result = compileStoryboardSpec(spec);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  const { elements, snapshots } = result.project.story;
  return snapshots
    .filter((snapshot) => snapshot.kind !== 'interim')
    .map((snapshot) => {
      const world = resolveWorldStates(elements, snapshot.states);
      return { world, elements, visible: Object.keys(world).filter((id) => world[id]!.opacity > 0.01) };
    });
}
const issuesOf = (spec: StoryboardSpec): string[] => compileStoryboardSpec(spec).issues;

describe('an element that comes back under a zoom (B1)', () => {
  it('is a new element when it showed only a part of itself before', () => {
    const faces = shown(
      specOf(`layout: row\nitems: Faces (scan-face), Search (search), Tags (tag)\nlook: icon\n${TOGETHER}`, 'layout: center\nitems: Faces\nlook: icon-label\nsay: Faces.', 'via: zoom into Faces\nlayout: row\nitems: Search (search)\nsay: Search.'),
    );
    const search = faces[2]!.visible.filter((id) => id.startsWith('search'));
    expect(search.some((id) => id.endsWith('-title'))).toBe(true);
    expect(search.some((id) => id.endsWith('-icon'))).toBe(true);
    const gamma = shown(
      specOf(`title: Gamma\nlayout: row\nitems: Alpha One (star), Beta (zap)\n${TOGETHER}`, 'layout: row\nitems: Alpha One, Beta\nsay: Two.', 'via: zoom into Alpha One\nlayout: row\nitems: Gamma, Delta\nreveal: together\nsay: In.'),
    );
    expect(gamma[2]!.visible.filter((id) => id.startsWith('gamma')).some((id) => id.endsWith('-title'))).toBe(true);
  });
});

describe('the sub-items of a box (B2)', () => {
  const plan = (first: string, rest = '') => `layout: columns\ncolumns: ${first} | Ship [Test]${rest}\nlook: container\n${TOGETHER}`;

  it('leave when the box no longer lists them, and the box closes the gap', () => {
    const [before, after] = shown(specOf(plan('Plan [Design, Build]'), plan('Plan [Design]', ' | Run')));
    expect(before!.visible).toContain('build');
    expect(after!.visible).not.toContain('build');
    expect(after!.visible).toEqual(expect.arrayContaining(['plan', 'design', 'ship', 'test', 'run']));
    const shape = (world: Record<string, { width: number; height: number }>) => world.plan!.height / world.plan!.width;
    expect(shape(after!.world)).toBeLessThan(shape(before!.world));
  });

  it('make another picture by leaving, and may come back', () => {
    const spec = specOf(plan('Plan [Design, Build]'), 'layout: columns\ncolumns: Plan [Design] | Ship\nsay: Less.', plan('Plan [Design, Build]'));
    const [, less, again] = shown(spec);
    expect(less!.visible).not.toContain('build');
    expect(again!.visible).toContain('build');
  });

  it('stay when the box is listed without any', () => {
    const [, after] = shown(specOf(plan('Plan [Design, Build]'), `layout: row\nitems: Plan, Ship, Run\n${TOGETHER}`));
    expect(after!.visible).toEqual(expect.arrayContaining(['design', 'build', 'test']));
  });

  it('are refused next to their box, also when they were taken out of it before (N1)', () => {
    const spec = specOf(plan('Plan [Design, Build]'), 'layout: row\nitems: Design\nothers: keep\nsay: Design.', 'layout: row\nitems: Plan, Design\nsay: Both.');
    const issues = issuesOf(spec).join('\n');
    expect(issues).toContain('"Design" is inside "Plan", and both are listed; list only the box, or only the item');
    expect(issues).not.toContain('"place"');
  });
});

describe('a list the layout does not read (N9)', () => {
  it('is reported once, and the items count', () => {
    const spec = specOf(`layout: row\nitems: One, Two\ncolumns: Three | Four\n${TOGETHER}`);
    expect(bodyItems(spec.scenes[0]!.snapshots[0]!).map(({ label }) => label)).toEqual(['One', 'Two']);
    const issues = issuesOf(spec);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain('"columns" does nothing in layout row');
  });
});

describe('a title by itself (B5)', () => {
  it('can be revised: it goes to the model and back without a body', () => {
    const spec = specOf('title: Hello\nsay: Hello.');
    expect(issuesOf(spec)).toEqual([]);
    const back = toSpec(toDraft(spec));
    expect(back.scenes[0]!.snapshots[0]).not.toHaveProperty('layout');
    expect(issuesOf(back)).toEqual([]);
  });
});

describe('what stays the same in a revision', () => {
  const ROW = 'items: Faces (scan-face), Search (search), Tags (tag)';
  const start = specOf(`# first\nlayout: row\n${ROW}\n${TOGETHER}`, '# second\nlayout: column\nitems: Faces, Search, Tags\nsay: The same, as a list.');
  const looked = (look: string) => specOf(`# first\nlayout: row\n${ROW}\nlook: icon\n${TOGETHER}`, `# second\nlayout: column\nitems: Faces, Search, Tags\n${look}say: The same, as a list.`);
  const options = { notes: [{ scene: 1, snapshot: 1, note: 'Icons only' }], approved: [{ scene: 1, snapshot: 2 }] };

  it('is the picture, not the fields, of an approved key snapshot (B4)', () => {
    const [issue, ...rest] = keptIssues(start, looked(''), options);
    expect(rest).toEqual([]);
    expect(issue).toContain('Key snapshot 1.2 "second" is approved, and a change in an earlier key snapshot changes its picture too ("Faces" is icon now and was icon-label');
    expect(issue).toContain('Write the old look out in it');
    expect(keptIssues(start, looked('look: icon-label\n'), options)).toEqual([]);
    expect([...unchangedKeySnapshots(start, looked('')).keys()]).toEqual([]);
    expect([...unchangedKeySnapshots(start, looked('look: icon-label\n')).keys()]).toEqual(['1.2']);
  });

  it('is not the default look of a main that was on screen (B3)', () => {
    const sidebar = (look: string) => specOf(`# first\nlayout: row\nitems: Hub (layers), A (star), B (zap)\n${TOGETHER}`, `# second\nlayout: sidebar\nmain: Hub\n${look}items: A, B\nsay: Beside it.`);
    const approved: KeySnapshotRef[] = [{ scene: 1, snapshot: 2 }];
    const notes = [{ scene: 1, snapshot: 1, note: 'x' }];
    expect(keptIssues(sidebar(''), sidebar('main-look: icon-bare\n'), { notes, approved })[0]).toContain('it changed: mainLook');
    expect(keptIssues(sidebar(''), sidebar('main-look: icon-label\n'), { notes, approved })).toEqual([]);
  });

  it('names a key snapshot without a name by its number (N6)', () => {
    const unnamed = (size: string) => specOf(`layout: row\n${ROW}\n${TOGETHER}`, `layout: column\nitems: Faces, Search, Tags\n${size}say: A list.`);
    const issues = keptIssues(unnamed(''), unnamed('size: large\n'), options);
    expect(issues).toEqual(['Key snapshot 1.2 is approved; return it exactly as it was (it changed: size)']);
  });
});

describe('reviseStoryboardSpec', () => {
  const revise = async (spec: StoryboardSpec, notes: RevisionNote[], change: (snapshots: DraftSnapshot[]) => void, notApplied: unknown[] = []) => {
    const draft = JSON.parse(JSON.stringify(toDraft(spec))) as ReturnType<typeof toDraft>;
    change(draft.scenes[0]!.snapshots);
    let calls = 0;
    const result = await reviseStoryboardSpec({ spec, notes, guide: 'G', maxAttempts: 1, chat: async () => ((calls += 1), JSON.stringify({ ...draft, notApplied })) });
    return { ...result, calls };
  };
  const pair = specOf(`# first\nlayout: row\nitems: One, Two\n${TOGETHER}`, '# second\nlayout: row\nitems: One, Two, Three\nsay: Three.');

  it('accepts other say lines that an earlier change forces, next to a refused note (B6a)', async () => {
    const notes = [{ scene: 1, snapshot: 1, note: 'Drop Two' }, { scene: 1, snapshot: 2, note: 'Make it blink' }];
    const result = await revise(
      pair,
      notes,
      ([first, second]) => {
        first!.items = first!.items.slice(0, 1);
        first!.layout = 'center';
        second!.say = ['Two.', 'Three.'];
      },
      [{ where: '1.2', partly: false, reason: 'No field for it.' }],
    );
    expect(result.issues).toEqual([]);
  });

  it('accepts a partly applied note whose change is in another key snapshot (B6b)', async () => {
    const result = await revise(pair, [{ scene: 1, snapshot: 2, note: 'Show One and Two big from the start, and blinking' }], ([first]) => void (first!.size = 'large'), [{ where: '1.2', partly: true, reason: 'No blinking.' }]);
    expect(result.issues).toEqual([]);
  });

  it('carries the audience and the takeaway over (N7)', async () => {
    const spec = { ...pair, audience: 'new hires', takeaway: 'Ask early.' };
    const result = await revise(spec, [{ scene: 1, snapshot: 1, note: 'Bigger' }], ([first]) => void (first!.size = 'large'));
    expect(result).toMatchObject({ ok: true, spec: { audience: 'new hires', takeaway: 'Ask early.' } });
    expect(read(result.text ?? '')).toMatchObject({ audience: 'new hires', takeaway: 'Ask early.' });
  });

  it('refuses a spec that does not compile without calling the model (N8)', async () => {
    const old = read(formatStoryboardSpec(specOf(`pattern: intro\nitems: One\n${TOGETHER}`)));
    const result = await revise(old, [{ scene: 1, snapshot: 1, note: 'Bigger' }], () => undefined);
    expect(result).toMatchObject({ ok: false, attempts: 0, calls: 0 });
    expect(result.issues[0]).toContain('pattern "intro" is gone');
  });
});
