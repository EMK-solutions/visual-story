import { describe, expect, it } from 'vitest';
import { crowdedSnapshots } from '../lint';
import { resolveWorldStates } from '../nesting';
import { toDraft } from '../spec-draft';
import { parseStoryboardSpec, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import type { ElementState, Project } from '../types';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { checkSpecDraft } from '../verbs/generate-spec';
import { keptIssues, unchangedKeySnapshots } from '../verbs/revise-spec';
import { castSpec } from '../verbs/spec-cast';
import { onFrame } from './camera-helpers';

const FRAME = { x: 0, y: 0, width: 1920, height: 1080 };

/** Each string is one key snapshot that comes in at once: its fields, joined by " / ". */
function specOf(...pictures: string[]): StoryboardSpec {
  const body = pictures.map((fields, index) => `### Key snapshot: ${'abcdef'[index]}\n${fields.split(' / ').map((line) => `- ${line}`).join('\n')}\n- reveal: together\n- say: Go.`);
  const parsed = parseStoryboardSpec(`# T\n## S\n${body.join('\n')}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

function compiled(...pictures: string[]): Project {
  const result = compileStoryboardSpec(specOf(...pictures));
  if (!result.ok) throw new Error(result.issues.join('\n'));
  expect(crowdedSnapshots(result.project)).toEqual([]);
  return result.project;
}

type Shown = Record<string, Pick<ElementState, 'x' | 'y' | 'width' | 'height'>>;

/** The boxes on the frame in a key snapshot, by id. */
function shown({ story }: Project, index: number): Shown {
  const still = story.snapshots.filter(({ kind }) => kind !== 'interim').at(index);
  if (!still) throw new Error(`no key snapshot ${index}`);
  const boxes = Object.entries(resolveWorldStates(story.elements, still.states)).filter(([, box]) => box.opacity > 0.01);
  return Object.fromEntries(boxes.map(([id, box]) => [id, onFrame(box, still.camera ?? FRAME)]));
}
const heightIn = (boxes: Shown, id: string): number => boxes[id]?.height ?? NaN;

describe('a zoom into a box that lists its sub-items', () => {
  const OVERVIEWS = ['layout: column / items: Sales [Inbound, Outbound]', 'layout: row / items: Sales [Inbound, Outbound]', 'layout: center / size: large / items: Sales [Inbound, Outbound]'];
  const INSIDE = ['layout: sidebar / main: Sales', 'layout: row', 'layout: column'].map((layout) => `via: zoom into Sales / ${layout} / items: Inbound, Outbound`);

  it.each(OVERVIEWS.flatMap((overview) => INSIDE.map((inside) => [overview, inside] as const)))('works from %s to %s', (overview, inside) => {
    const logo = 'layout: grid / items: Acme / at: Acme top-left / size: small';
    for (const pictures of [[overview, inside], [logo, `${overview} / others: keep`, inside]]) {
      expect(Object.keys(shown(compiled(...pictures), pictures.length - 1))).toEqual(expect.arrayContaining(['inbound', 'outbound']));
    }
  });
});

describe('a corner that a move on lists again', () => {
  const GOAL = 'layout: grid / items: Goal / at: Goal top-left / size: small';
  const LAST = 'via: move on / layout: grid / items: Goal, Schools, Firms / at: Goal top-left';
  const last = (...pictures: string[]): SpecKeySnapshot | undefined => {
    const result = checkSpecDraft(JSON.stringify(toDraft(specOf(...pictures))));
    expect(result.issues).toEqual([]);
    return result.spec?.scenes[0]?.snapshots.at(-1);
  };
  const labels = (snapshot: SpecKeySnapshot | undefined): string[] | undefined => snapshot?.items.map(({ label }) => label);

  it('is only left out while it still stands there', () => {
    expect(labels(last(GOAL, LAST))).toEqual(['Schools', 'Firms']);
    expect(labels(last(GOAL, 'layout: row / others: keep / items: Goal, Ann', LAST))).toEqual(['Goal', 'Schools', 'Firms']);
    expect(labels(last(GOAL, 'layout: row / others: keep / title: Goal / items: Ann, Ben', LAST))).toEqual(['Goal', 'Schools', 'Firms']);
    expect(labels(last('layout: row / items: Ann, Ben', `via: move on / ${GOAL}`, 'via: back', LAST))).toEqual(['Goal', 'Schools', 'Firms']);
  });

  it('stays in the list when it has more to show, or when the grid has sizes', () => {
    expect(last(GOAL, LAST.replace('Goal,', 'Goal [Trees, Water],'))?.items[0]?.subItems).toHaveLength(2);
    expect(last(GOAL, `${LAST} / bigger: Goal`)).toMatchObject({ bigger: 'Goal', items: [{ label: 'Goal' }, {}, {}] });
    expect(last(GOAL, `${LAST} / widths: 30%, 70%`)).toMatchObject({ widths: [30, 70], items: [{ label: 'Goal' }, {}, {}] });
  });
});

it('a ring of three leaves room for a larger main', () => {
  const ring = 'layout: ring / main: Hub (globe) / items: Alpha, Beta, Gamma';
  const [plain, larger] = [ring, `${ring} / bigger: Hub`].map((fields) => shown(compiled(fields), 0)) as [Shown, Shown];
  const share = (boxes: Shown): number => heightIn(boxes, 'hub') / heightIn(boxes, 'alpha');
  expect(heightIn(larger, 'hub')).toBeGreaterThan(heightIn(plain, 'hub') * 1.15);
  expect(share(larger) / share(plain)).toBeGreaterThan(1.3);
});

describe('the size of a title that stays', () => {
  const FIRST = 'layout: center / title: Our plan / items: Support';
  const NEXT = 'layout: row / title: Our plan / items: Support, Offers (mail)';
  const approved = [{ scene: 1, snapshot: 2 }];
  const notes = [{ scene: 1, snapshot: 1, note: 'Change it' }];

  it('is the ordinary one after a picture with bigger', () => {
    const two = 'layout: row / title: Our plan / items: Support, Other';
    const plain = shown(compiled(two, NEXT), 1);
    expect(shown(compiled(`${two} / bigger: Our plan`, NEXT), 1)).toEqual(plain);
    expect(heightIn(shown(compiled(`${two} / bigger: Support`, NEXT), 1), 'our-plan')).toBeCloseTo(heightIn(plain, 'our-plan'), 2);
    expect(shown(compiled(`${FIRST} / bigger: Our plan`, NEXT), 1)).toEqual(shown(compiled(FIRST, NEXT), 1));
    expect(shown(compiled(`${FIRST} / bigger: Our plan`, 'via: move on / layout: center / items: Other', 'via: back', NEXT), -1)).toEqual(shown(compiled(FIRST, 'via: move on / layout: center / items: Other', 'via: back', NEXT), -1));
  });

  it('is compared as drawn, so only a real change is reviewed again, and none is refused', () => {
    const opening = 'layout: center / items: AI Media Library';
    const titled = 'title: AI Media Library / layout: row / items: Search, Faces';
    const before = specOf(opening, titled);
    const small = specOf(`${opening} / size: small`, titled);
    expect([...unchangedKeySnapshots(before, small).keys()]).toEqual([]);
    expect(keptIssues(before, small, { notes, approved })).toEqual([]);
    // The size of the item below it changes, the title does not.
    expect([...unchangedKeySnapshots(specOf(FIRST, NEXT), specOf(`${FIRST} / size: small`, NEXT)).keys()]).toEqual(['1.2']);
    expect([...unchangedKeySnapshots(specOf(FIRST, NEXT), specOf(`${FIRST} / bigger: Our plan`, NEXT)).keys()]).toEqual(['1.2']);
  });

  it('stays when the only item below it is the larger one', () => {
    const first = 'layout: column / title: Payroll (rocket) / items: Launch (clock)';
    const next = 'layout: row / title: Payroll (rocket) / items: Finance (tag), Offers (mail)';
    const title = (...pictures: string[]): number => heightIn(shown(compiled(...pictures), 1), 'payroll-title');
    expect(title(`${first} / bigger: Launch`, next)).toBeCloseTo(title(first, next), 4);
  });

  it('is the ordinary one again after a picture that only kept the title', () => {
    const corner = (label: string, cell: string): string => `layout: grid / items: ${label} / at: ${label} ${cell} / size: small`;
    const pictures = (first: string): string[] => [first, `${corner('Ann', 'bottom-right')} / others: keep`, 'title: Our plan / layout: row / items: Support, Offers'];
    const first = `title: Our plan / ${corner('Ben', 'bottom-left')}`;
    expect(shown(compiled(...pictures(`${first} / bigger: Our plan`)), 2)).toEqual(shown(compiled(...pictures(first)), 2));
  });
});

describe('a label that comes back in another way', () => {
  const LIST = 'layout: column / items: Finance, Ann, Ben / look: text';
  const ROW = 'layout: row / items: Finance, Ann, Ben / look: text';

  it('leaves the picture it came from as it was', () => {
    const last = 'layout: row / items: Payroll, Finance, Support / size: hero';
    const without = ROW.replace('Finance, ', '');
    expect(shown(compiled(ROW, without, last), 0)).toEqual(shown(compiled(ROW), 0));
    expect(castSpec(specOf(ROW, without, last)).pictures[0]?.[2]?.items[1]).toMatchObject({ id: 'finance-2', isNew: true });
  });

  it('keeps its element when it is drawn the same way', () => {
    expect(castSpec(specOf(ROW, ROW.replace('Finance, ', ''), ROW)).pictures[0]?.[2]?.items[0]).toMatchObject({ id: 'finance', isNew: true });
  });

  it.each(['layout: row / items: Payroll, Finance, Support / look: text', 'layout: center / items: Finance / look: text', 'title: Finance / layout: row / items: Payroll, Support'])('does not change a list, also when it stays on screen: %s', (next) => {
    for (const pictures of [[LIST, next], [LIST, LIST.replace('Finance, ', ''), next]]) {
      const first = shown(compiled(...pictures), 0);
      expect(heightIn(first, 'finance')).toBeCloseTo(heightIn(first, 'ann'), 4);
      // Its words are centred in its box, so the box starts a little further left.
      const [own, peer] = [first.finance?.x ?? NaN, first.ann?.x ?? NaN];
      expect(Math.abs(peer - own)).toBeLessThan(0.02);
      expect(first).toMatchObject(Object.fromEntries(Object.entries(shown(compiled(LIST), 0)).map(([id, box]) => [id, { height: expect.closeTo(box.height, 4) as number }])));
    }
  });
});

it('a box that comes back as its title keeps the sub-items that others: keep keeps', () => {
  const project = compiled('layout: row / items: Sales [Inbound, Outbound], Support [Chat, Mail]', 'via: zoom into Sales / layout: row / items: Inbound, Outbound', 'layout: row / items: Sales / others: keep');
  expect(Object.keys(shown(project, 2))).toEqual(expect.arrayContaining(['sales-title', 'inbound', 'outbound']));
});

it('a zoom that has no clear place for its element does not open the view instead', () => {
  const project = compiled('layout: grid / items: Sales, Support, Growth, Pay', 'via: zoom into Sales / layout: row / items: Support, Growth');
  expect(Object.keys(shown(project, 1))).toEqual(expect.arrayContaining(['sales', 'support', 'growth']));
});

it('a label that comes back in another look keeps its icon and tone', () => {
  const result = castSpec(specOf('layout: row / items: Sales (tag), Support (star)', 'layout: row / items: Ann, Ben', 'layout: row / items: Sales, Support (moon) / look: icon'));
  expect(result.issues).toEqual([]);
  expect(result.pictures[0]?.[2]?.items).toMatchObject([{ id: 'sales-2', item: { icon: 'lucide:tag' } }, { id: 'support-2', item: { icon: 'lucide:moon' } }]);
});

describe('a card or a box that shows as its label among texts', () => {
  const TEXTS = 'layout: row / items: Support, Offers, Leads / look: text';
  const CARDS = 'layout: row / items: Support (zap), Contracts (globe)';

  it.each([CARDS, `${CARDS} / look: icon-top`, 'layout: row / items: Support [Ann, Ben], Contracts [Cid, Dan]'])('is as large as the texts beside it, after %s', (before) => {
    for (const layout of ['row', 'grid', 'column', 'sidebar / main: Hub (globe)']) {
      const after = shown(compiled(before, TEXTS.replace('layout: row', `layout: ${layout}`)), 1);
      expect(heightIn(after, 'support-title')).toBeCloseTo(heightIn(after, 'offers'), 2);
    }
  });

  it('does not change with a later look', () => {
    const [alone, followed] = [shown(compiled(TEXTS), 0), shown(compiled(TEXTS, `${CARDS} / look: icon-label`), 0)];
    expect(heightIn(followed, 'support-title')).toBeCloseTo(heightIn(alone, 'support'), 2);
    expect(heightIn(followed, 'offers')).toBeCloseTo(heightIn(alone, 'offers'), 2);
  });
});
