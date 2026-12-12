import { describe, expect, it } from 'vitest';
import { resolveWorldStates } from '../nesting';
import { restInShapeOf } from '../interpolate';
import { parseStoryboardSpec } from '../storyboard-spec';
import type { Element, ElementState } from '../types';
import { compositeLayout, splitLines, textFont } from '../verbs/children';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { pictureIssues } from '../lint';

/** Compiles key snapshots, each a string of fields, and reads the pictures back. */
function pictures(...snapshots: string[]) {
  const body = snapshots.map((fields) => `### Key snapshot\n${fields.split('\n').map((line) => `- ${line}`).join('\n')}`).join('\n');
  const parsed = parseStoryboardSpec(`# T\n## S\n${body}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  const result = compileStoryboardSpec(parsed.spec);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  const { elements, snapshots: all } = result.project.story;
  const keys = all.filter((snapshot) => snapshot.kind !== 'interim');
  return snapshots.map((_fields, index) => {
    const key = keys[index]!;
    const world = resolveWorldStates(elements, key.states);
    const element = (id: string): Element => elements.find((each) => each.id === id)!;
    const font = (id: string): number => {
      const { content } = element(id);
      return textFont(world[id]!.height, content.kind === 'text' ? content.lines : undefined);
    };
    const roots = elements.filter((each) => !each.parentId && (world[each.id]?.opacity ?? 0) > 0).map((each) => world[each.id]!);
    const width = Math.max(...roots.map((box) => box.x + box.width)) - Math.min(...roots.map((box) => box.x));
    return { world, element, font, width: width / 1920, issues: pictureIssues(elements, key, result.project.frame) };
  });
}

const SAY = 'reveal: together\nsay: Hi.';

describe('cards and boxes fill their cells', () => {
  it('sets four cards in a row at 36 px or more, long labels on two lines', () => {
    const [picture] = pictures(`layout: row\nitems: Sign up, Connect your data, Invite your team, See first report\n${SAY}`);
    const ids = ['sign-up', 'connect-your-data', 'invite-your-team', 'see-first-report'];
    for (const id of ids) expect(picture!.font(`${id}-title`)).toBeGreaterThanOrEqual(36);
    expect(picture!.element('connect-your-data-title').content).toMatchObject({ lines: 2 });
    expect(picture!.element('sign-up-title').content).not.toHaveProperty('lines');
    expect(new Set(ids.map((id) => Math.round(picture!.world[id]!.height))).size).toBe(1);
    expect(picture!.width).toBeGreaterThan(0.85);
    expect(picture!.world['sign-up']!.height).toBeGreaterThan(190);
  });

  it('sets the items of four boxes at 36 px or more, over the width of the frame', () => {
    const [picture] = pictures(`layout: columns\ncolumns: Autumn [Settling in, Reading tests] | Winter [Science fair, School play] | Spring [Sports week, Class trip] | Summer [Exams, Graduation]\nlook: container\n${SAY}`);
    expect(picture!.font('reading-tests-title')).toBeGreaterThanOrEqual(36);
    expect(picture!.font('autumn-title')).toBeGreaterThan(picture!.font('reading-tests-title'));
    expect(picture!.width).toBeGreaterThan(0.85);
    expect(picture!.issues).toEqual([]);
  });

  it('follows the size of the key snapshot', () => {
    const fontAt = (size: string) => pictures(`layout: row\nitems: One, Two, Three\nsize: ${size}\n${SAY}`)[0]!.font('one-title');
    expect(fontAt('small')).toBeLessThan(fontAt('normal'));
    expect(fontAt('normal')).toBeLessThan(fontAt('large'));
  });

  it('keeps a card that is also a title on one line', () => {
    const [, second] = pictures(`layout: row\nitems: Connect your data (plug), Invite your team (users), See first report (chart-bar), Sign up (user)\n${SAY}`, `title: Connect your data\nlayout: row\nitems: Files (file), Tables (table)\n${SAY}`);
    expect(second!.element('connect-your-data-title').content).not.toHaveProperty('lines');
  });

  it('gives a box with a long title the width it needs', () => {
    const label = 'Departments and locations';
    const [picture] = pictures(`layout: row\nitems: ${label} [Sales], Team [Anna]\nlook: container\n${SAY}`);
    const title = picture!.element('departments-and-locations-title');
    expect(title.content.kind === 'text' && title.content.lines).toBeFalsy();
    expect(picture!.world['departments-and-locations-title']!.width).toBeGreaterThan(label.length * picture!.font('departments-and-locations-title') * 0.5);
  });
});

describe('the title', () => {
  it('is never smaller than the labels below it, as a text or as a card', () => {
    const [text] = pictures(`title: Marketing\nlayout: row\nitems: Plan, Do\nlook: text\nsize: large\n${SAY}`);
    expect(text!.font('marketing')).toBeGreaterThanOrEqual(text!.font('plan'));
    const [card] = pictures(`title: Marketing (megaphone)\nlayout: row\nitems: Plan, Do\nsize: large\n${SAY}`);
    expect(card!.font('marketing-title')).toBeGreaterThanOrEqual(card!.font('plan-title'));
    const [, kept] = pictures('layout: center\nitems: Library (library)\nsize: small\nsay: Hi.', `title: Library\nlayout: row\nitems: Plan (star), Do (check)\n${SAY}`);
    expect(kept!.font('library-title')).toBeGreaterThanOrEqual(kept!.font('plan-title') - 0.01);
  });
});

describe('a box with an icon', () => {
  it('shows it beside its title', () => {
    const [picture] = pictures(`layout: row\nitems: Anna (user) [CEO], Ben (user) [CTO]\nlook: container\n${SAY}`);
    const [box, icon, title] = ['anna', 'anna-icon', 'anna-title'].map((id) => picture!.world[id]!);
    expect(picture!.element('anna-icon')).toMatchObject({ parentId: 'anna', content: { kind: 'icon', icon: 'lucide:user' } });
    expect(icon!.opacity).toBeGreaterThan(0);
    expect(icon!.x + icon!.width).toBeLessThan(title!.x);
    expect((icon!.x + title!.x + title!.width) / 2).toBeCloseTo(box!.x + box!.width / 2, 0);
  });
});

describe('natural sizes', () => {
  it('splits a label where the longer line is shortest', () => {
    expect(splitLines('Connect your data', (line) => line.length)).toEqual(['Connect', 'your data']);
    expect(splitLines('Graduation', (line) => line.length)).toEqual(['Graduation']);
  });

  it('centres the title of an empty box in its height, and drops the height once a child shows', () => {
    const elements: Element[] = [
      { id: 'box', content: { kind: 'group', titleId: 'title', height: 400 } },
      { id: 'title', parentId: 'box', content: { kind: 'text', text: 'Box' } },
      { id: 'child', parentId: 'box', content: { kind: 'text', text: 'Child' } },
    ];
    const empty = compositeLayout(elements[0]!, elements.slice(0, 2));
    expect(empty.size.height).toBe(400);
    expect(empty.boxes.title!.y + empty.boxes.title!.height / 2).toBe(200);
    expect(compositeLayout(elements[0]!, elements).size.height).toBeLessThan(400);
  });
});

describe('restInShapeOf', () => {
  it('makes the move from the resting box an even scale', () => {
    const state = (width: number, height: number): ElementState => ({ x: 0, y: 0, width, height, opacity: 1 });
    const rest = restInShapeOf(state(900, 144), state(200, 72));
    expect(rest).toMatchObject({ width: 450, height: 72, x: -125 });
    expect(900 / rest.width).toBeCloseTo(144 / rest.height);
    expect(restInShapeOf(state(100, 0), state(200, 72))).toMatchObject({ width: 200 });
  });
});
