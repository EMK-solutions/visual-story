import { describe, expect, it } from 'vitest';
import { toDraft, type SpecDraft } from '../spec-draft';
import { parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import { checkSpecDraft } from '../verbs/generate-spec';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { withDatesAsCaptions } from '../verbs/spec-dates';
import { draftHints, withoutOddIcon } from '../verbs/spec-hints';
import { withOneList } from '../verbs/spec-tidy';

/** A spec of key snapshots, each its fields joined by " / ". */
function specOf(...pictures: string[]): StoryboardSpec {
  const body = pictures.map((fields, index) => `### Key snapshot: k${index + 1}\n${fields.split(' / ').map((line) => `- ${line}`).join('\n')}\n- reveal: together\n- say: Line ${index + 1}.`);
  const parsed = parseStoryboardSpec(`# T\n## S\n${body.join('\n')}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

const replyOf = (spec: StoryboardSpec): string => JSON.stringify(toDraft(spec));

describe('a timeline with its dates as labels', () => {
  const QUARTERS = 'layout: timeline / items: Q1 — Billing rewrite, Q2 — Beta, Q3 — Partner API';
  const TURNED = 'layout: timeline / items: Billing rewrite — Q1, Beta — Q2, Partner API — Q3';
  const same = (...pictures: string[]): void => {
    const spec = specOf(...pictures);
    expect(withDatesAsCaptions(spec)).toBe(spec);
  };

  it.each([
    ['Q1 2025', 'H2 2025'],
    ['1999', '2006'],
    ['January', 'Sept 2026'],
    ['12 March', 'March 14th 2026'],
    ['Week 1', 'Day 30'],
    ['2026-03-01', '14.03.2026'],
    ['Monday', 'friday'],
  ])('swaps %s and %s with their captions', (first, second) => {
    const { items } = withDatesAsCaptions(specOf(`layout: timeline / items: ${first} — Start, ${second} — Finish`)).scenes[0]!.snapshots[0]!;
    expect(items).toEqual([{ label: 'Start', caption: first }, { label: 'Finish', caption: second }]);
  });

  it('renames the stops in the rest of the story', () => {
    expect(withDatesAsCaptions(specOf(`${QUARTERS} / bigger: Q3`, 'items: q2 / others: dim / bigger: Q2', 'via: zoom into Q3', 'via: back'))).toEqual(
      specOf(`${TURNED} / bigger: Partner API`, 'items: Beta / others: dim / bigger: Beta', 'via: zoom into Partner API', 'via: back'),
    );
    expect(withDatesAsCaptions(specOf('layout: timeline / items: Q1 — Billing rewrite, Q2 — Beta', QUARTERS))).toEqual(specOf('layout: timeline / items: Billing rewrite — Q1, Beta — Q2', TURNED));
  });

  it('swaps under a title, which is no stop', () => {
    expect(withDatesAsCaptions(specOf(`title: Our roadmap / ${QUARTERS}`, 'items: Q2 / others: dim'))).toEqual(specOf(`title: Our roadmap / ${TURNED}`, 'items: Beta / others: dim'));
    same(`title: Beta / ${QUARTERS}`);
    same(`title: Q2 / ${QUARTERS}`);
  });

  it('leaves a timeline that is right, half dated, or not certain', () => {
    same(TURNED);
    same('layout: timeline / items: Q1 — Billing rewrite, Kickoff — Beta');
    same('layout: timeline / items: Q1 — Billing rewrite, Q2');
    same('layout: timeline / items: Q1 — January, Q2 — Beta');
    same('layout: timeline / items: 640 — Replies, 820 — Visits');
    same('layout: timeline / items: Q1 — Release, Q2 — Release');
    same('layout: row / items: Q1 — Billing rewrite, Q2 — Beta');
  });

  it('leaves the story when a stop or a milestone is an element of another picture', () => {
    same(QUARTERS, 'layout: row / items: Q1, Q2');
    same('layout: row / items: Q1, Q2', 'via: move on / layout: row / items: A, B', `via: move on / ${QUARTERS}`);
    same(QUARTERS, 'layout: column / title: Q2 / items: A, B');
    same(QUARTERS, 'layout: center / items: Beta');
    same(QUARTERS, 'layout: timeline / items: Q3 — Other plan, Q4 — Launch');
    same(QUARTERS, 'layout: timeline / items: Q1, Q2, Q3, Q4');
  });

  it('is done in a draft, not in a revision, and not where the milestone is too long for a label', () => {
    const text = (kind?: 'revision') => checkSpecDraft(replyOf(specOf(QUARTERS)), undefined, kind).text;
    expect(text()).toContain('Billing rewrite — Q1');
    expect(text('revision')).toContain('Q1 — Billing rewrite');
    const long = `layout: timeline / items: ${['Q1', 'Q2', 'Q3', 'Q4', 'Q1 2027', 'Q2 2027', 'Q3 2027'].map((date, index) => `${date} — Internationalisation${index}`).join(', ')}`;
    expect(checkSpecDraft(replyOf(specOf(long)), undefined).text).toContain(' — Internationalisation0');
  });
});

describe('columns in a layout that shows one list', () => {
  const draftOf = (layout: string, items: string[], columns: string[][], more: object = {}): string => {
    const draft = toDraft(specOf('layout: row / items: A, B'));
    const blank = draft.scenes[0]!.snapshots[0]!.items[0]!;
    const list = (labels: string[]) => labels.map((label) => ({ ...blank, label }));
    const snapshot = { ...draft.scenes[0]!.snapshots[0]!, layout, items: list(items), columns: columns.map(list), ...more };
    return JSON.stringify({ ...draft, scenes: [{ title: 'S', snapshots: [snapshot] }] } as SpecDraft);
  };
  const listed = (reply: string, kind?: 'revision') => checkSpecDraft(reply, undefined, kind);

  it.each(['timeline', 'cycle', 'sequence', 'row'])('become the items of a %s', (layout) => {
    for (const columns of [[['A'], ['B'], ['C']], [['A', 'B', 'C']]]) {
      const { ok, text } = listed(draftOf(layout, [], columns));
      expect(ok).toBe(true);
      expect(text).toContain('- items: A, B, C');
      expect(text).not.toContain('columns');
    }
  });

  it('go when they repeat the items, or their captions', () => {
    expect(listed(draftOf('timeline', ['A', 'B', 'C'], [['A'], ['C', 'B']])).issues).toEqual([]);
    const dated = specOf('layout: timeline / items: A — 1999, B — 2006');
    const withYears = { ...dated, scenes: dated.scenes.map((scene) => ({ ...scene, snapshots: scene.snapshots.map((each) => ({ ...each, columns: [[{ label: '1999' }], [{ label: '2006' }]] })) })) };
    expect(withOneList(withYears)).toEqual(dated);
  });

  it('stay for the checker when they say more, or mean another layout', () => {
    const told = expect.stringContaining('"columns" does nothing');
    expect(listed(draftOf('timeline', ['A', 'B'], [['A'], ['D']])).issues).toContainEqual(told);
    expect(listed(draftOf('row', [], [['A', 'B'], ['C']])).issues).toContainEqual(told);
    expect(listed(draftOf('column', [], [['A'], ['B']])).issues).toContainEqual(told);
    expect(listed(draftOf('sequence', [], [['A'], ['B']], { direction: 'down' })).issues).toContainEqual(told);
    expect(listed(draftOf('timeline', [], [['A'], ['B'], ['C']]), 'revision').issues).toContainEqual(told);
  });
});

describe('the only icon among several items', () => {
  const ROW = 'layout: row / items: Growth (trending-up), Cost, Risk';
  const BRIEF = 'Show growth, cost and risk.';
  const same = (brief: string, ...pictures: string[]): void => {
    const spec = specOf(...pictures);
    expect(withoutOddIcon(spec, brief)).toBe(spec);
  };

  it('goes in the whole story', () => {
    expect(withoutOddIcon(specOf(ROW, 'items: Growth (trending-up) / others: dim', 'layout: column / items: Cost, Growth (trending-up)'), BRIEF)).toEqual(
      specOf('layout: row / items: Growth, Cost, Risk', 'items: Growth / others: dim', 'layout: column / items: Cost, Growth'),
    );
  });

  it('goes from the middle of sides, so the draft passes at once', () => {
    const { spec } = checkSpecDraft(replyOf(specOf('layout: sides / main: Engine (cog) / columns: Costs, Prices | Report')), undefined, 'draft', BRIEF);
    expect(spec?.scenes[0]?.snapshots[0]?.main).toEqual({ label: 'Engine' });
    expect(draftHints(spec!, BRIEF)).toEqual([]);
  });

  it('stays when the brief speaks of icons, or is not known', () => {
    same('Show growth with a rocket icon, cost and risk.', ROW);
    same('Our logo, then cost and risk.', ROW);
    expect(checkSpecDraft(replyOf(specOf(ROW))).text).toContain('Growth (trending-up)');
    expect(checkSpecDraft(replyOf(specOf(ROW)), undefined, 'revision', BRIEF).text).toContain('Growth (trending-up)');
  });

  it('stays when the brief names what it shows, or has another word for it', () => {
    const launch = (icon: string) => [`layout: row / items: Design, Build, Launch (${icon})`, `layout: timeline / items: Design, Build, Launch (${icon})`];
    const asked = (icon: string, brief: string): void => launch(icon).forEach((picture) => same(brief, picture));
    asked('rocket', 'Three steps in a row: Design, Build, Launch. Put a small rocket next to Launch.');
    asked('star', 'Design, Build, Launch, with stars at the launch.');
    asked('flags', 'Design, Build, Launch, with a flag at the end.');
    asked('battery-full', 'Design, Build, Launch; batteries beside the last one.');
    asked('circle-check', 'Design, Build, Launch, the last one with a tick.');
    for (const word of ['sign', 'mark', 'check', 'photo', 'drawing', 'badge']) asked('zap', `Design, Build, Launch, the last one with a ${word}.`);
    const brief = 'Put a small rocket next to Launch.';
    expect(draftHints(checkSpecDraft(replyOf(specOf(launch('rocket')[0]!)), undefined, 'draft', brief).spec!, brief)).toEqual([expect.stringContaining('only "Launch" has an icon')]);
    // Part of another word, or too short to tell.
    for (const [icon, text] of [['rocket', 'Costs skyrocketed.'], ['arrow-up', 'Wrap up with the launch.']] as const) {
      expect(withoutOddIcon(specOf(launch(icon)[0]!), text)).toEqual(specOf('layout: row / items: Design, Build, Launch'));
    }
  });

  it('stays where the element is alone, shown by its icon, a heading, or beside others with one', () => {
    same(BRIEF, ROW, 'layout: center / items: Growth (trending-up)');
    same(BRIEF, ROW, 'via: zoom into Growth');
    same(BRIEF, ROW, 'layout: row / look: icon / items: Growth (trending-up), Cost');
    same(BRIEF, 'layout: row / look: icon-top / items: Growth (trending-up), Cost, Risk');
    same(BRIEF, ROW, 'layout: column / title: Growth (trending-up) / items: Cost, Risk');
    same(BRIEF, ROW, 'layout: sidebar / main: Growth (trending-up) / items: Cost, Risk');
    same(BRIEF, ROW, 'layout: row / items: Growth (trending-up), Trust (shield)');
    same(BRIEF, 'layout: row / items: Growth (trending-up), Cost');
    same(BRIEF, 'layout: row / items: Growth (trending-up), Cost (coins), Risk');
  });

  it('is not told to the model when the brief asks for one icon', () => {
    const told = [expect.stringContaining('only "Growth" has an icon')];
    expect(draftHints(specOf(ROW), 'Growth with a small rocket icon, then cost and risk.')).toEqual([]);
    expect(draftHints(specOf(ROW), 'Growth, cost and risk, each with an icon.')).toEqual(told);
    expect(draftHints(specOf(ROW), 'A rocket icon for growth; icons for the rest too.')).toEqual(told);
    expect(draftHints(specOf(ROW), BRIEF)).toEqual(told);
  });
});

describe('equal widths in a timeline', () => {
  it('are taken as they are: the stops stand where they do without them', () => {
    const STOPS = 'layout: timeline / items: A — Q1, B — Q2, C — Q3, D — Q4';
    const numbers = (fields: string): number[] => {
      const checked = checkSpecDraft(replyOf(specOf(fields)));
      if (!checked.spec) throw new Error(checked.issues.join('\n'));
      const result = compileStoryboardSpec(checked.spec);
      if (!result.ok) throw new Error(result.issues.join('\n'));
      return Object.values(result.project.story.snapshots.at(-1)!.states).flatMap(({ x, y, width, height }) => [x, y, width, height]);
    };
    const without = numbers(STOPS);
    numbers(`${STOPS} / widths: 25%, 25%, 25%, 25%`).forEach((value, index) => expect(value).toBeCloseTo(without[index]!, 6));
  });
});
