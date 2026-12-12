import { describe, expect, it } from 'vitest';
import { resolveWorldStates } from '../nesting';
import { toDraft, type DraftSnapshot } from '../spec-draft';
import { parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import { textFont } from '../verbs/children';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { checkSpecDraft } from '../verbs/generate-spec';
import { keptIssues, reviseStoryboardSpec } from '../verbs/revise-spec';

const TOGETHER = 'reveal: together\nsay: Hi.';

/** One scene; each string is a key snapshot: its fields, one per line. A first line `# name` names it. */
function specOf(...snapshots: string[]): StoryboardSpec {
  const text = snapshots.map((fields) => {
    const [first = '', ...rest] = fields.split('\n');
    const isNamed = first.startsWith('# ');
    return `### Key snapshot${isNamed ? `: ${first.slice(2)}` : ''}\n${(isNamed ? rest : [first, ...rest]).map((line) => (line.startsWith('  ') ? line : `- ${line}`)).join('\n')}`;
  });
  const parsed = parseStoryboardSpec(`# T\n## S\n${text.join('\n')}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

/** The key snapshots of a spec that compiles: what shows in each, and the type size of a text. */
function shown(...snapshots: string[]) {
  const result = compileStoryboardSpec(specOf(...snapshots));
  if (!result.ok) throw new Error(result.issues.join('\n'));
  const { elements, snapshots: all } = result.project.story;
  return all
    .filter((snapshot) => snapshot.kind !== 'interim')
    .map(({ states }) => {
      const world = resolveWorldStates(elements, states);
      const font = (id: string): number => {
        const content = elements.find((each) => each.id === id)?.content;
        return textFont(world[id]!.height, content?.kind === 'text' ? content.lines : undefined);
      };
      return { world, elements, font, visible: Object.keys(world).filter((id) => world[id]!.opacity > 0.01) };
    });
}

describe('a box that was a title in between (R1)', () => {
  it('comes back without what it held', () => {
    const [, title, again] = shown(
      `layout: row\nitems: Basic [Email help], Pro [Phone help]\n${TOGETHER}`,
      `title: Pro\nlayout: row\nitems: Fast setup, Own manager\n${TOGETHER}`,
      `layout: row\nitems: Basic [Chat], Pro [Chat]\n${TOGETHER}`,
    );
    expect(title!.visible).not.toContain('phone-help');
    expect(again!.visible).not.toContain('phone-help');
    expect(again!.visible.filter((id) => /^chat(-2)?$/.test(id))).toHaveLength(2);
    expect(again!.world.pro!.height).toBeCloseTo(again!.world['basic-2']!.height);
  });
});

describe('an approved key snapshot (R2)', () => {
  const before = specOf(`layout: row\nitems: Support (headphones), Sales (tag)\n${TOGETHER}`, `layout: row\nitems: Support, Sales\nothers: keep\nsay: Two.`);
  const after = specOf(`layout: row\nitems: Support (headphones), Sales (tag)\n${TOGETHER}`, `layout: row\nitems: Support, Sales [Leads]\nsay: Two.`);

  it('is another picture when a later one turns its card into a box', () => {
    const [issue] = keptIssues(before, after, { notes: [{ scene: 1, snapshot: 2, note: 'Put Leads inside Sales' }], approved: [{ scene: 1, snapshot: 1 }] });
    expect(issue).toContain('Key snapshot 1.1 is approved, and "Sales" is drawn in another way there because of what another key snapshot makes of it');
  });

  it('stays the same when nothing in it is drawn in another way', () => {
    expect(keptIssues(before, before, { notes: [], approved: [{ scene: 1, snapshot: 1 }] })).toEqual([]);
  });
});

describe('a sub-item that is a box later (R4)', () => {
  it('is another element, so the first picture keeps its cards', () => {
    const [first, second] = shown(
      `layout: row\nitems: Marketing (megaphone) [Email (mail), Social posts (share)], Sales (tag) [Leads (users), Deals (star)]\n${TOGETHER}`,
      `layout: center\nitems: Email [Open rate, Clicks]\n${TOGETHER}`,
    );
    expect(first!.elements.find((each) => each.id === 'email')?.content.kind).toBe('card');
    const { width, height } = first!.world['social-posts-icon']!;
    expect(width).toBeCloseTo(height);
    expect(second!.visible).toEqual(expect.arrayContaining(['email-2', 'open-rate', 'clicks']));
  });

  it('has a box as wide as its label', () => {
    const [, alone] = shown(`layout: center\nitems: Finance [Quarterly business review, Audit]\n${TOGETHER}`, `layout: center\nitems: Quarterly business review\nlook: box\n${TOGETHER}`);
    const id = 'quarterly-business-review-2-title';
    expect(alone!.world[id]!.width / alone!.font(id)).toBeGreaterThan(25 * 0.5);
  });
});

describe('the room of a label in capitals (R5)', () => {
  it('is as wide as its letters, in a title and in a box', () => {
    const [picture] = shown(`title: COMMUNITY\nlayout: row\nitems: ROADMAP 2026 (map), WHAT WE DO (info)\nlook: box\n${TOGETHER}`);
    // Widths in ems of the labels in the player's font (Inter bold is about this wide).
    for (const [id, ems] of [['community', 6.7], ['roadmap-2026-title', 7.7], ['what-we-do-title', 6.8]] as const) {
      expect(picture!.world[id]!.width / picture!.font(id), id).toBeGreaterThan(ems);
    }
  });
});

describe('elements that stand together (R6)', () => {
  it('are equally large when they entered in different key snapshots', () => {
    const items = ['Email archive', 'Data protection', 'Sign off', 'Search', 'Tags', 'Alerts'];
    const [, grid] = shown(`layout: column\nitems: ${items.slice(0, 3).join(', ')}\n${TOGETHER}`, `layout: grid\nitems: ${items.join(', ')}\n${TOGETHER}`);
    const ids = items.map((label) => label.toLowerCase().replace(' ', '-'));
    const sizes = new Set(ids.map((id) => `${Math.round(grid!.world[id]!.width)}x${Math.round(grid!.world[id]!.height)} ${Math.round(grid!.font(`${id}-title`))}`));
    expect(sizes.size).toBe(1);
  });
});

describe('labels in line', () => {
  it('have one type size in a box in a column, with an icon or without (nit 4)', () => {
    const [picture] = shown(`layout: column\nitems: Plan [Design (pen-tool), Build a longer thing]\n${TOGETHER}`);
    expect(picture!.font('design-title')).toBeCloseTo(picture!.font('build-a-longer-thing-title'));
    const { width } = picture!.world['build-a-longer-thing-title']!;
    expect(width / picture!.font('build-a-longer-thing-title')).toBeGreaterThan(20 * 0.5);
  });

  it('leave the icons of a row on one line when one label wraps (nit 5)', () => {
    const [picture] = shown(`layout: row\nitems: Search (search), Automatic photo tagging (tag), Alerts (bell)\nlook: icon-top\n${TOGETHER}`);
    const tops = ['search', 'automatic-photo-tagging', 'alerts'].map((id) => picture!.world[`${id}-icon`]!.y);
    expect(tops[1]).toBeCloseTo(tops[0]!);
    expect(tops[2]).toBeCloseTo(tops[0]!);
  });
});

describe('a revision (R3, nits 2 and 7)', () => {
  const unnamed = specOf(`layout: row\nitems: One, Two\n${TOGETHER}`, `layout: row\nitems: One, Two, Three\nsay: Three.`);
  const named = specOf(`# start\nlayout: row\nitems: One, Two\n${TOGETHER}`, `# all\nlayout: row\nitems: One, Two, Three\nsay: Three.`);

  it('may name what had no name', () => {
    expect(keptIssues(unnamed, named, { notes: [{ scene: 1, snapshot: 2, note: 'Bigger' }], approved: [{ scene: 1, snapshot: 1 }] })).toEqual([]);
    const inScene = (spec: StoryboardSpec, title: string): StoryboardSpec => ({ ...spec, scenes: spec.scenes.map((scene) => ({ ...scene, title })) });
    const approved = [{ scene: 1, snapshot: 1 }];
    expect(keptIssues(inScene(unnamed, ''), inScene(named, 'Start'), { notes: [], approved })).toEqual([]);
    expect(keptIssues(inScene(unnamed, 'Start'), inScene(named, 'Other'), { notes: [], approved })).not.toEqual([]);
    expect(keptIssues(named, unnamed, { notes: [{ scene: 1, snapshot: 2, note: 'Bigger' }], approved: [{ scene: 1, snapshot: 1 }] })).toHaveLength(1);
  });

  it('may write another reveal where one thing is new at most', () => {
    const other = specOf(`layout: row\nitems: One, Two\n${TOGETHER}`, `layout: row\nitems: One, Two, Three\nreveal: together\nsay: Three.`);
    expect(keptIssues(unnamed, other, { notes: [], approved: [{ scene: 1, snapshot: 2 }] })).toEqual([]);
  });

  it('may list an element of an approved key snapshot when it says so twice', async () => {
    const kept = specOf('# logo\nlayout: grid\nitems: Acme\nat: Acme top-left\nlook: text\nsize: small\nsay: Acme.', '# plans\nlayout: row\nitems: Basic, Pro\nothers: keep\nlook: text\nsay:\n  - Basic.\n  - Pro.');
    const next = toDraft(kept);
    Object.assign(next.scenes[0]!.snapshots[1]!, { items: ['Basic', 'Acme', 'Pro'].map((label) => ({ label })) } as Partial<DraftSnapshot>);
    const result = await reviseStoryboardSpec({ spec: kept, notes: [{ scene: 1, snapshot: 2, note: 'Put the Acme logo between the two plans' }], approved: [{ scene: 1, snapshot: 1 }], guide: 'G', chat: async () => JSON.stringify({ ...next, notApplied: [] }) });
    expect(result).toMatchObject({ ok: true, attempts: 2 });
    expect(result.attemptIssues[0]![0]).toContain('return the same answer again');
  });
});

describe('a line for a new main (nit 8)', () => {
  const say = 'reveal: one by one\nsay:\n  - Hub.\n  - A.\n  - B.\n  - C.';

  it.each(['ring', 'sidebar'])('brings it in first, by itself, in a %s', (layout) => {
    const beats = shown(`layout: ${layout}\nmain: Hub (star)\nitems: A one, B two, C three\n${say}`);
    const result = compileStoryboardSpec(specOf(`layout: ${layout}\nmain: Hub (star)\nitems: A one, B two, C three\n${say}`));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { elements, snapshots } = result.project.story;
    const spoken = snapshots.slice(-4).map(({ states }) => {
      const world = resolveWorldStates(elements, states);
      return ['hub', 'a-one', 'b-two', 'c-three'].filter((id) => (world[id]?.opacity ?? 0) > 0.5);
    });
    expect(spoken).toEqual([['hub'], ['hub', 'a-one'], ['hub', 'a-one', 'b-two'], ['hub', 'a-one', 'b-two', 'c-three']]);
    expect(beats.at(-1)!.visible).toContain('hub');
  });

  it('waits for its line after a settle still too', () => {
    const result = compileStoryboardSpec(specOf(`layout: row\ntitle: Old\nitems: Old one, Old two\n${TOGETHER}`, `layout: ring\ntitle: Old\nmain: Hub (star)\nitems: A one, B two, C three\n${say}`));
    if (!result.ok) throw new Error(result.issues.join('\n'));
    const { elements, snapshots } = result.project.story;
    const settle = snapshots.find(({ title }) => title?.endsWith('· settle'))!;
    expect(resolveWorldStates(elements, settle.states).hub?.opacity ?? 0).toBe(0);
  });

  it('is one too many when the main was on screen', () => {
    const result = compileStoryboardSpec(specOf('layout: center\nitems: Hub (star)\nlook: icon-label\nsay: Hub.', `layout: ring\nmain: Hub\nitems: A one, B two, C three\n${say}`));
    expect(result.ok).toBe(false);
  });
});

describe('a drafted spec, tidied', () => {
  const tidied = (...snapshots: string[]) => {
    const result = checkSpecDraft(JSON.stringify(toDraft(specOf(...snapshots.map((fields, index) => `# picture ${index + 1}\n${fields}`)))));
    expect(result.issues).toEqual([]);
    return result.spec!.scenes[0]!.snapshots;
  };
  const ROOMS = 'layout: row\nitems: Triage (heart), Beds (bed)\nreveal: together\nsay: Rooms.';

  it('drops the columns of a grid whose rows have different lengths, and keeps them for equal rows', () => {
    const grid = (rows: string) => `layout: grid\nrows: ${rows}\ngrid: 2 columns\n${TOGETHER}`;
    expect(tidied(grid('Release | Search, Dark mode'))[0]).not.toHaveProperty('gridColumns');
    expect(tidied(grid('Release, Plans | Search, Dark mode'))[0]).toHaveProperty('gridColumns', 2);
  });

  it('joins the lines of a picture that comes in one beat', () => {
    expect(tidied('layout: center\nitems: One plan\nlook: text\nsay:\n  - Here is what we do.\n  - One plan.')[0]!.say).toEqual(['Here is what we do. One plan.']);
    expect(tidied('layout: row\nitems: Plan, Build\nreveal: together\nsay:\n  - Plan.\n  - And build.')[0]!.say).toEqual(['Plan. And build.']);
    expect(tidied('layout: row\nitems: Plan, Build\nsay:\n  - Plan.\n  - And build.')[0]!.say).toHaveLength(2);
  });

  it('leaves the line for the camera move apart', () => {
    const zoom = (say: string) => tidied(ROOMS, `via: zoom into Triage\nlayout: row\nitems: Vitals, Bay\nreveal: together\nsay:\n${say}`)[1]!.say;
    expect(zoom('  - Into triage.\n  - Two steps.')).toEqual(['Into triage.', 'Two steps.']);
    expect(zoom('  - Into triage.\n  - Two.\n  - Steps.')).toEqual(['Into triage.', 'Two. Steps.']);
  });
});

describe('a title alone', () => {
  it('reads as large with an icon as a title in words, and stays so when the body comes', () => {
    const [, alone, over] = shown(`layout: row\nitems: Marketing (megaphone), Sales (tag)\nlook: icon-bare\n${TOGETHER}`, 'title: Marketing\nsay: Marketing.', `title: Marketing\nlayout: grid\nrows: Manager | Relations, Research, Campaigns\nlook: text\n${TOGETHER}`);
    expect(alone!.font('marketing-title')).toBeGreaterThan(50);
    expect(over!.font('marketing-title')).toBeCloseTo(alone!.font('marketing-title'));
    expect(over!.font('manager')).toBeGreaterThan(50);
  });
});
