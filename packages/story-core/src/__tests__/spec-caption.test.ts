import { describe, expect, it } from 'vitest';
import { parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import { resolveWorldStates } from '../nesting';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { castSpec } from '../verbs/spec-cast';
import { textFont } from '../verbs/children';
import { boxOf, midX, midY } from './place-helpers';

/** Each string is one key snapshot: its fields, one per line; the say lines apart by ` / `. */
function specOf(...snapshots: string[]): StoryboardSpec {
  const field = (line: string): string => (/^\s*say:/.test(line) ? ['- say:', ...line.trim().slice(4).split(' / ').map((each) => `  - ${each.trim()}`)].join('\n') : `- ${line.trim()}`);
  const parsed = parseStoryboardSpec(`# T\n## S\n${snapshots.map((fields, index) => `### Key snapshot: k${index + 1}\n${fields.trim().split('\n').map(field).join('\n')}`).join('\n')}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

const issuesOf = (...snapshots: string[]): string[] => compileStoryboardSpec(specOf(...snapshots)).issues;

/** The world boxes of what shows in every key snapshot, and the smallest type of its labels and captions. */
function keysOf(...snapshots: string[]) {
  const result = compileStoryboardSpec(specOf(...snapshots));
  if (!result.ok) throw new Error(result.issues.join('\n'));
  const { elements, snapshots: stills } = result.project.story;
  const contentOf = (id: string) => elements.find((element) => element.id === id)!.content;
  const keys = stills
    .filter(({ kind }) => kind !== 'interim')
    .map((still) => {
      const shown = Object.fromEntries(Object.entries(resolveWorldStates(elements, still.states)).filter(([, box]) => box.opacity > 0.01));
      const fonts = Object.entries(shown).flatMap(([id, box]) => {
        const content = contentOf(id);
        return content.kind === 'text' ? [textFont(box.height, content.lines)] : [];
      });
      return { shown, smallest: (Math.min(...fonts) * 1920) / (still.camera?.width ?? 1920) };
    });
  return { keys, contentOf, script: result.script, stills };
}
type Shown = ReturnType<typeof keysOf>['keys'][number]['shown'];
const boxesOf = (shown: Shown) => Object.fromEntries(Object.entries(shown).map(([id, box]) => [id, boxOf(box)]));

describe('a caption in each look', () => {
  const picture = (look: string, more = '') => `layout: row\nlook: ${look}\nitems: Maria (user) — Head of People, Tom (user)\nreveal: together\nsay: Hi${more}`;

  it.each([['icon-label', 140], ['icon-top', 323], ['icon-top-circle', 323], ['icon-top-outline', 323], ['text', 140]])('stands under the label with look %s', (look, height) => {
    const { keys: [key], contentOf } = keysOf(picture(look));
    const { maria, tom, 'maria-title': title, 'maria-caption': caption } = key!.shown;
    expect(contentOf('maria-caption')).toMatchObject({ kind: 'text', text: 'Head of People', style: 'caption' });
    expect(midY(caption)).toBeGreaterThan(midY(title));
    expect(look === 'icon-label' ? caption!.x - title!.x : midX(caption) - midX(title)).toBeCloseTo(0);
    // The one without a caption is as high, and its label as large.
    expect(tom!.height).toBeCloseTo(maria!.height);
    expect(key!.shown['tom-title']!.height).toBeCloseTo(title!.height);
    const own = contentOf('maria');
    expect(own.kind === 'card' && (own.height ?? height)).toBeGreaterThanOrEqual(height);
  });

  it('makes room for a label of two lines', () => {
    const { contentOf } = keysOf('layout: row\nlook: icon-top\nitems: Workplace culture (users) — how we meet, Customer happiness (heart), Time off (sun), Pay (wallet), Growth (sprout)\nreveal: together\nsay: Hi');
    expect(['workplace-culture', 'pay'].map((id) => contentOf(id))).toEqual([expect.objectContaining({ height: 387 }), expect.objectContaining({ height: 387 })]);
  });

  it('takes two lines where one long caption would keep every card small', () => {
    const team = (last: string) => `layout: row\nlook: icon-top\nitems: Maria (user) — Payroll, Tom (user) — Recruiter, Aisha (user) — Finance, Jon (user) — ${last}\nreveal: together\nsay: Hi`;
    const [short, long] = [keysOf(team('Legal')), keysOf(team('Learning and Development'))];
    expect(['maria', 'jon'].map((id) => long.contentOf(`${id}-caption`))).toEqual([expect.not.objectContaining({ lines: 2 }), expect.objectContaining({ lines: 2 })]);
    const [plain, wrapped] = [short.keys[0]!.shown, long.keys[0]!.shown];
    expect(wrapped['maria-title']!.height).toBeGreaterThan(plain['maria-title']!.height * 0.8);
    // The icons, the labels and the first lines of the captions still stand in a row.
    expect(wrapped['jon-icon']!.y).toBeCloseTo(wrapped['maria-icon']!.y);
    expect(wrapped['jon-caption']!.y).toBeCloseTo(wrapped['maria-caption']!.y);
    expect(wrapped['jon']!.height).toBeCloseTo(wrapped['maria']!.height);
  });

  it('takes two lines under a loose text and in a one-row card too', () => {
    for (const look of ['text', 'icon-label']) {
      const { contentOf, keys: [key] } = keysOf(`layout: row\nlook: ${look}\nitems: Basic — everything a small team needs to start, Family — more, Supporter — most, Lifetime — all\nreveal: together\nsay: Hi`);
      expect(contentOf('basic-caption')).toMatchObject({ lines: 2 });
      expect(contentOf('family-caption')).not.toMatchObject({ lines: 2 });
      expect(key!.shown['family-title']!.height).toBeCloseTo(key!.shown['basic-title']!.height);
    }
  });

  it('is left out where only the icon shows, and comes with the label', () => {
    for (const look of ['icon', 'icon-bare']) {
      const { keys } = keysOf(picture(look), 'layout: row\nlook: icon-label\nitems: Maria, Tom\nsay: Hi');
      expect(keys.map(({ shown }) => Object.keys(shown).some((id) => id.endsWith('caption')))).toEqual([false, true]);
    }
  });

  it('stands at the left in a list of texts', () => {
    const { keys: [key] } = keysOf('layout: column\nlook: text\nitems: Remote — from anywhere, Office — two days a week, Hybrid\nreveal: together\nsay: Hi');
    const { shown } = key!;
    expect(new Set(['remote-title', 'remote-caption', 'office-title', 'office-caption', 'hybrid-title'].map((id) => Math.round(shown[id]!.x))).size).toBe(1);
  });

  it('is refused in a box, in what a box holds, and in the title', () => {
    expect(issuesOf('title: Plan — now\nlayout: row\nlook: container\nitems: Sales — x [Leads — y], Ops\nreveal: together\nsay: Hi')).toEqual([
      '1.1 (row): "Sales" can\'t have a caption, as it is a box with sub-items; leave the caption out',
      '1.1 (row): "Leads" can\'t have a caption in a box; use look icon-label, icon-top or text',
      '1.1 (row): "Plan" can\'t have a caption in the title; leave it out, or list it in items',
    ]);
  });

  it('is refused when it is too long to read', () => {
    expect(issuesOf(`layout: row\nitems: Sales — ${'abc '.repeat(13).trim()}x, Ops\nreveal: together\nsay: Hi`)).toEqual(['1.1 (row): the caption of "Sales" has 52 letters, at most 40; shorten it or say it']);
    expect(issuesOf(`layout: column\nitems: Sales — ${'m'.repeat(40)}, Ops\nreveal: together\nsay: Hi`)).toEqual([]);
  });
});

describe('the briefs', () => {
  it.each(['icon-label', 'icon-top'])('kl4-04: four people in a row with their roles, look %s', (look) => {
    const { keys } = keysOf(`layout: row\nlook: ${look}\nitems: Maria (user) — Head of People, Tom (user) — Recruiter, Aisha (user) — Payroll, Jon (user) — Learning and Development\nsay: A. / B. / C. / D.`);
    expect(keys).toHaveLength(1);
    expect(keys[0]!.smallest).toBeGreaterThanOrEqual(20);
    expect(new Set(['maria', 'tom', 'aisha', 'jon'].map((id) => Math.round(keys[0]!.shown[id]!.height))).size).toBe(1);
  });

  it('kl4-06: three prices under their names', () => {
    const { keys } = keysOf('layout: row\nlook: text\nitems: Basic — 5 dollars a month, Family — 12 dollars a month, Supporter — 25 dollars a month\nsay: A. / B. / C.');
    expect(keys).toHaveLength(1);
    expect(keys[0]!.smallest).toBeGreaterThanOrEqual(20);
    expect(keys[0]!.shown['basic-title']!.height).toBeCloseTo(keys[0]!.shown['supporter-title']!.height);
  });
});

describe('a caption an item gets later', () => {
  const LOOKS = ['icon-top', 'icon-label', 'text'];
  const first = (look: string) => `layout: row\nlook: ${look}\nitems: Assembly (cog), Painting (paintbrush), Packaging (package)\nsay: A. / B. / C.`;
  const tour = ['Assembly', 'Painting', 'Packaging'].flatMap((label) => [`via: zoom into ${label}\nsay: Closer.`, 'via: back\nsay: Back.']);
  const recap = (look: string, say: string, via = '') => `${via}layout: row\nlook: ${look}\nitems: Assembly — busy, Painting — slow, Packaging — fine\nsay: ${say}`;

  it.each(LOOKS)('kl3-08: leaves the pictures before it as they were, look %s', (look) => {
    const before = keysOf(first(look), ...tour);
    for (const say of ['Busy. / Slow. / Fine.', 'Busy, slow, fine.']) {
      for (const via of ['', 'via: zoom into Assembly\nsay: Closer.']) {
        const { keys } = keysOf(first(look), ...tour, ...(via ? [via, recap(look, say, 'via: back\n')] : [recap(look, say)]));
        // A text that gets a caption has its words in a part of its own, in the same box.
        const ids = ['assembly', 'painting', 'packaging'];
        expect(ids.map((id) => boxOf(keys[0]!.shown[id]))).toEqual(ids.map((id) => boxOf(before.keys[0]!.shown[id])));
        if (look !== 'text') expect(before.keys.map(({ shown }) => boxesOf(shown))).toEqual(keys.slice(0, before.keys.length).map(({ shown }) => boxesOf(shown)));
        expect(Object.keys(keys[before.keys.length - 1]!.shown).filter((id) => id.endsWith('caption'))).toEqual([]);
        expect(Object.keys(keys.at(-1)!.shown).filter((id) => id.endsWith('caption'))).toEqual(['assembly-caption', 'painting-caption', 'packaging-caption']);
        expect(keys.at(-1)!.smallest).toBeGreaterThanOrEqual(20);
      }
    }
  });

  it('has a line of its own, or all share one', () => {
    const revealOf = (say: string) => keysOf(first('icon-top'), recap('icon-top', say)).script.scenes[0]!.steps.at(-1);
    expect(revealOf('Busy. / Slow. / Fine.')).toMatchObject({ reveal: 'one-by-one', picture: { body: { inside: { assembly: ['assembly-caption'] } } } });
    expect(revealOf('Busy, slow, fine.')).toMatchObject({ reveal: 'together', lines: ['Busy, slow, fine.'] });
    expect(issuesOf(first('icon-top'), recap('icon-top', 'Busy. / Slow.'))).toEqual(['1.2 (row): 2 say lines for 3 new items; write a short spoken sentence about each, in this order: "busy", "slow", "fine"']);
    // Next to a new item, which has a line too.
    expect(issuesOf(first('icon-top'), 'layout: row\nitems: Assembly — busy, Painting, Shipping (truck)\nsay: Busy. / And shipping.')).toEqual([]);
  });

  it('can come to the element in the middle, and in a zoom', () => {
    const ring = 'layout: ring\nmain: Hub (star)\nitems: A, B, C\nsay: A. / B. / C.';
    expect(Object.keys(keysOf(ring, ring.replace('(star)', '— all in one').replace('A. / B. / C.', 'One.')).keys.at(-1)!.shown)).toContain('hub-caption');
    const { keys } = keysOf(first('icon-label'), 'via: zoom into Assembly\nitems: Assembly — the busiest of all our lines\nsay: Busy.', 'via: back\nlayout: row\nitems: Painting, Assembly, Packaging\nsay: Back.');
    expect(keys.map(({ shown }) => 'assembly-caption' in shown)).toEqual([false, true, false]);
  });

  it('comes back with its element, without a line', () => {
    const { keys } = keysOf(first('icon-label'), 'via: zoom into Assembly\nitems: Assembly — busy\nsay: Busy.', 'via: back\nsay: Back.', 'layout: center\nitems: Break\nsay: Break.', 'layout: row\nitems: Assembly, Break\nsay: Again.');
    expect(Object.keys(keys.at(-1)!.shown)).toContain('assembly-caption');
  });

  it('holds for the whole story', () => {
    expect(issuesOf(recap('icon-top', 'A. / B. / C.').replace('Assembly', 'Assembly (cog)').replace('Painting', 'Painting (cog)').replace('Packaging', 'Packaging (cog)'), 'layout: row\nitems: Assembly — slow, Painting\nsay: No.')).toContain(
      '1.2: "Assembly" had the caption "busy" in 1.1, not "slow"; a caption holds for the whole story',
    );
    // As its label alone, a card could not show it.
    expect(issuesOf(recap('icon-label', 'A. / B. / C.'), 'layout: row\nlook: text\nitems: Assembly\nsay: No.')).toEqual(['1.2: "Assembly" is icon-label in 1.1 and can\'t become text while it stays on screen; use one look for both']);
  });

  it('still waits in a picture that is tried alone', () => {
    const crowd = (name: string) => `layout: row\nitems: Assembly, ${Array.from({ length: 19 }, (_, index) => `${name} ${index}`).join(', ')}\nreveal: together\nsay: All.`;
    const issues = issuesOf(crowd('Item'), crowd('Thing'), 'layout: row\nitems: Assembly — busy, Painting\nsay: Busy. / And painting.');
    expect(issues).toEqual([expect.stringMatching(/^1\.1 \(row\): 20 items do not fit/), expect.stringMatching(/^1\.2 \(row\): 20 items do not fit/)]);
  });

  it('is told by its own words in the arrivals', () => {
    const picture = castSpec(specOf(first('icon-top'), recap('icon-top', 'x'))).pictures[0]![1]!;
    expect(picture.units).toEqual(['assembly-caption', 'painting-caption', 'packaging-caption']);
    expect(picture.arrivals[0]).toEqual({ owner: 'Assembly', isNew: false, children: ['busy'], canShareOne: true });
  });
});

describe('the marks of a later step', () => {
  it('go the way of the caption: a status has a line, a number comes quietly', () => {
    const [scene] = castSpec(specOf('layout: column\nitems: Pay, Ship\nreveal: together\nsay: x', 'layout: column\nnumbers: yes\nitems: Pay (done), Ship\nsay: x', 'layout: column\nitems: Pay (todo)\nsay: x')).pictures;
    expect(scene![1]).toMatchObject({ units: ['pay-flag'], marks: { told: { pay: [{ id: 'pay-flag', text: 'Done' }] }, quiet: { pay: ['pay-number'], ship: ['ship-number'] }, waiting: [] } });
    expect(scene![0]!.marks.waiting).toEqual(['pay-flag', 'pay-number', 'ship-number']);
    expect(castSpec(specOf('items: Pay (done)\nsay: x', 'items: Pay (todo)\nsay: x')).issues).toEqual(['1.2: "Pay" had the status "done" in 1.1, not "todo"; a status holds for the whole story']);
  });

  it('a number takes another element for a label that comes back in another place', () => {
    const numbered = (items: string) => `layout: column\nnumbers: yes\nitems: ${items}\nsay: x`;
    const [scene] = castSpec(specOf(numbered('Pay, Ship'), 'layout: row\nitems: X, Y\nsay: x', numbered('Ship, Pay'))).pictures;
    expect(scene![2]!.items.map(({ id, number }) => [id, number])).toEqual([['ship-2', 1], ['pay-2', 2]]);
  });
});
