import { describe, expect, it } from 'vitest';
import { resolveWorldStates } from '../nesting';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { castSpec } from '../verbs/spec-cast';
import { keptIssues } from '../verbs/revise-spec';
import { midX, midY } from './place-helpers';
import { issuesOf, keysOf, specOf, type Shown } from './spec-helpers';

/** The layout `timeline`: stops on one line, through the whole compile. */

const QUARTERS = 'layout: timeline\nitems: Billing rewrite — Q1, Mobile app — Q2, Public API — Q3, Data export — Q4';
const TOGETHER = 'reveal: together\nsay: A.';

const dotsOf = (shown: Shown) => Object.keys(shown).filter((id) => id.endsWith('-dot')).sort((a, b) => midX(shown[a]) - midX(shown[b]));
const linesOf = (shown: Shown) => Object.keys(shown).filter((id) => id.endsWith('--line') && (shown[id]?.draw ?? 0) > 0.99);
const chainOf = (dots: readonly string[]) => dots.slice(1).map((dot, index) => `${dots[index]}--${dot}--line`);
/** How far apart the numbers are. */
const spread = (values: readonly number[]) => Math.max(...values) - Math.min(...values);

/** One height for the dots, the line from the first to the last of them, and every text inside the frame and its stop. */
function expectOneLine(shown: Shown) {
  const dots = dotsOf(shown);
  expect(spread(dots.map((id) => midY(shown[id])))).toBeLessThan(0.01);
  expect(linesOf(shown).sort()).toEqual(chainOf(dots).sort());
  for (const dot of dots) {
    const stop = dot.slice(0, -'-dot'.length);
    expect(midX(shown[dot]), dot).toBeCloseTo(midX(shown[stop]), 1);
    expect(midY(shown[`${stop}-title`]), dot).toBeGreaterThan(midY(shown[dot]));
    if (shown[`${stop}-caption`]) expect(midY(shown[`${stop}-caption`]), dot).toBeLessThan(midY(shown[dot]));
  }
}

/** The world of every still, interim ones too. */
const worldsOf = ({ elements, stills }: ReturnType<typeof keysOf>) => stills.map(({ states }) => Object.fromEntries(Object.entries(resolveWorldStates(elements, states)).filter(([, box]) => box.opacity > 0.01)));

describe('the stops of a timeline', () => {
  it('come one by one, and the line grows to the last one (kl5-01)', () => {
    const built = keysOf(`title: Roadmap\n${QUARTERS}\nsay: A. / B. / C. / D.`);
    const worlds = worldsOf(built).filter((world) => dotsOf(world).length > 0);
    expect(worlds.map((world) => [dotsOf(world).length, linesOf(world).length])).toEqual([[1, 0], [2, 1], [3, 2], [4, 3]]);
    worlds.forEach(expectOneLine);
    expect(dotsOf(worlds.at(-1)!)).toEqual(['billing-rewrite-dot', 'mobile-app-dot', 'public-api-dot', 'data-export-dot']);
    expect(built.keys[0]!.smallest).toBeGreaterThan(35);
  });

  it('stay on one line when one is bigger, after an opening text (kl5-02)', () => {
    const { keys } = keysOf('items: Our story\nlook: text\nsay: Hi.', 'layout: timeline\nitems: One garage — 1999, First warehouse — 2005, A million meals — 2012, New kitchen — 2018, Ten million meals — 2024\nbigger: Ten million meals\nsay: A. / B. / C. / D. / E.');
    const { shown } = keys[1]!;
    expectOneLine(shown);
    expect(dotsOf(shown)).toHaveLength(5);
    expect(shown['ten-million-meals-dot']!.width).toBeGreaterThan(shown['new-kitchen-dot']!.width * 1.19);
    expect(shown).not.toHaveProperty('our-story');
  });

  it('are drawn larger in a wider share of the width (kl5-03)', () => {
    const { shown } = keysOf('layout: timeline\nitems: Now — Faster search, Next — Sharing, Later — Offline mode\nwidths: 45%, 33%, 22%\nsay: A. / B. / C.').keys[0]!;
    expectOneLine(shown);
    const [now, next, later] = ['now', 'next', 'later'].map((id) => shown[id]!);
    expect([now!.width / next!.width, now!.width / later!.width]).toEqual([expect.closeTo(45 / 33, 1), expect.closeTo(45 / 22, 1)]);
    expect(now!.height).toBeGreaterThan(next!.height);
    expect(next!.height).toBeGreaterThan(later!.height);
  });

  it('keep the first line of a label at one height, with one line or two', () => {
    const { keys, contentOf } = keysOf(`layout: timeline\nitems: Build, Review with the whole customer team, Launch, Learn, Repeat\n${TOGETHER}`);
    const { shown } = keys[0]!;
    expectOneLine(shown);
    expect(contentOf('build-title')).not.toHaveProperty('lines');
    expect(contentOf('review-with-the-whole-customer-team-title')).toMatchObject({ lines: 2 });
    const scale = shown.build!.height / 340;
    // The words stand in the middle of their box: half a line above it starts a label of one line, a whole line one of two.
    const line = 33.28 * 1.15 * scale;
    expect(midY(shown['build-title']) - line / 2).toBeCloseTo(midY(shown['review-with-the-whole-customer-team-title']) - line, 1);
  });

  it('can be seven, with icons in the dots', () => {
    const { keys, contentOf } = keysOf(`title: T\nlayout: timeline\nitems: Kickoff — Mon, First design review (star) — Tue, Build — Wed, Test — Thu, Public beta — Fri, Launch (rocket) — Sat, Rest — Sun\n${TOGETHER}`);
    const { shown, smallest } = keys[0]!;
    expectOneLine(shown);
    expect(dotsOf(shown)).toHaveLength(7);
    expect(smallest).toBeGreaterThanOrEqual(20);
    expect(contentOf('launch-dot')).toMatchObject({ kind: 'icon', icon: 'lucide:rocket' });
    expect(contentOf('rest-dot')).toEqual({ kind: 'shape', shape: 'circle' });
    expect(shown['launch-dot']!.width).toBeGreaterThan(shown['rest-dot']!.width * 2);
    expect(midY(shown['launch-title'])).toBeCloseTo(midY(shown['rest-title']), 1);
  });

  it('are stops whatever the look', () => {
    for (const look of ['text', 'box', 'icon-top']) expect(keysOf(`layout: timeline\nlook: ${look}\nitems: Hire (users), Ship (rocket)\n${TOGETHER}`).contentOf('hire'), look).toMatchObject({ kind: 'card', variant: 'stop', surface: 'none' });
  });
});

describe('a timeline from picture to picture', () => {
  it('takes a stop in the middle, and the line goes through it', () => {
    const { keys, contentOf } = keysOf(`layout: timeline\nitems: Hire, Ship\n${TOGETHER}`, 'layout: timeline\nitems: Hire, Build, Ship\nsay: B.');
    keys.forEach(({ shown }) => expectOneLine(shown));
    expect(linesOf(keys[0]!.shown)).toEqual(['hire-dot--ship-dot--line']);
    expect(dotsOf(keys[1]!.shown)).toEqual(['hire-dot', 'build-dot', 'ship-dot']);
    expect(contentOf('hire')).toMatchObject({ variant: 'stop' });
  });

  it('lights one stop, and one that is bigger', () => {
    const { keys } = keysOf(`${QUARTERS}\n${TOGETHER}`, 'items: Public API\nothers: dim\nsay: B.', 'items: Public API\nbigger: Public API\nothers: dim\nsay: C.');
    keys.forEach(({ shown }) => expectOneLine(shown));
    const dimmed = ({ shown }: (typeof keys)[number]) => ['billing-rewrite', 'mobile-app', 'public-api', 'data-export'].filter((id) => shown[id]!.opacity < 1);
    expect(keys.map(dimmed)).toEqual([[], ['billing-rewrite', 'mobile-app', 'data-export'], ['billing-rewrite', 'mobile-app', 'data-export']]);
    expect(keys[1]!.shown['public-api-dot']).toEqual(keys[0]!.shown['public-api-dot']);
    expect(keys[2]!.shown['public-api-dot']!.width).toBeGreaterThan(keys[0]!.shown['public-api-dot']!.width);
  });

  it('gives a kept stop a caption later, and nothing moves', () => {
    const { keys } = keysOf(`layout: timeline\nitems: Hire, Build, Ship\n${TOGETHER}`, 'layout: timeline\nitems: Hire, Build — March, Ship\nsay: B.');
    expect(Object.keys(keys[0]!.shown).filter((id) => id.endsWith('-caption'))).toEqual([]);
    expect(Object.keys(keys[1]!.shown).filter((id) => id.endsWith('-caption'))).toEqual(['build-caption']);
    const { 'build-caption': _caption, ...rest } = keys[1]!.shown;
    expect(rest).toEqual(keys[0]!.shown);
  });

  it('keeps an approved picture when a revision adds a caption after it', () => {
    const first = `layout: timeline\nitems: Hire, Build, Ship\n${TOGETHER}`;
    const before = [first, 'items: Build\nothers: dim\nsay: B.'];
    const after = [first, 'items: Build — March\nothers: dim\nsay: B.'];
    const options = { notes: [{ scene: 1, snapshot: 2, note: 'Say when Build ends' }], approved: [{ scene: 1, snapshot: 1 }] };
    expect(keptIssues(specOf(...before), specOf(...after), options)).toEqual([]);
    expect(keysOf(...after).keys[0]!.shown).toEqual(keysOf(...before).keys[0]!.shown);
    expect(keptIssues(specOf(...before), specOf(first.replace('Build', 'Build — March'), before[1]!), options)).toContainEqual(expect.stringContaining('is approved'));
  });

  it('keeps its line when a later picture keeps the timeline without listing it', () => {
    const { keys } = keysOf(`layout: timeline\nsize: small\nitems: Hire, Ship\n${TOGETHER}`, 'title: Our plan\nothers: keep\nsay: B.');
    keys.forEach(({ shown }) => expectOneLine(shown));
  });

  it('zooms into one stop and back', () => {
    const story = [`${QUARTERS}\n${TOGETHER}`, 'via: zoom into Mobile app\nsize: hero\nsay: B.', 'via: back\nsay: C.'];
    const { keys } = keysOf(...story);
    expect(linesOf(keys[1]!.shown)).toEqual([]);
    expect(Object.keys(keys[1]!.shown).filter((id) => !id.endsWith('--line')).sort()).toEqual(['mobile-app', 'mobile-app-caption', 'mobile-app-dot', 'mobile-app-title']);
    expect(keys[1]!.smallest).toBeGreaterThan(keys[0]!.smallest * 1.3);
    // The way back shows the timeline's own picture again.
    const result = compileStoryboardSpec(specOf(...story));
    const beats = result.ok ? Object.values(result.project.story.scenes).flatMap((scene) => scene.beats.map(({ snapshotId }) => snapshotId)) : [];
    expect(beats).toHaveLength(3);
    expect(beats[2]).toBe(beats[0]);
    expect(beats[1]).not.toBe(beats[0]);
  });

  it('names the stop it zoomed into above its parts', () => {
    const { keys } = keysOf(`${QUARTERS}\n${TOGETHER}`, 'via: zoom into Mobile app\ntitle: Mobile app\nlayout: row\nitems: Login (key), Cards (star)\nsay: B. / C.', 'via: back\nsay: D.');
    const { shown } = keys[1]!;
    expect(shown).not.toHaveProperty('mobile-app-dot');
    expect(midY(shown['mobile-app-title'])).toBeLessThan(shown.login!.y);
  });
});

describe('the issues of a timeline', () => {
  const only = (fields: string) => issuesOf(`layout: timeline\n${fields}\n${TOGETHER}`);

  it('are told for what a stop cannot be or hold', () => {
    expect(only('items: Hire (done), Ship')).toEqual([expect.stringMatching(/^1\.1 \(timeline\): "Hire" is a stop of a timeline and can't have a status/)]);
    expect(only('items: Hire [Ads, Calls], Ship')).toEqual([expect.stringMatching(/^1\.1 \(timeline\): "Hire" is a stop of a timeline and can't hold sub-items/)]);
    expect(only('numbers: yes\nitems: Hire, Ship')).toEqual([expect.stringMatching(/^1\.1 \(timeline\): "numbers" does nothing in layout timeline/)]);
    expect(only('direction: down\nitems: Hire, Ship')).toContain('1.1 (timeline): a timeline runs across; use sequence with direction: down');
    expect(only('look: stat\nitems: 37, 38')).toEqual(['1.1 (timeline): a timeline shows its labels as stops; leave look: stat out']);
  });

  it('are told for one stop and for eight', () => {
    expect(only('items: Hire')).toEqual(['1.1 (timeline): a timeline needs at least two stops; use center for one']);
    expect(only('items: A, B, C, D, E, F, G, H')).toEqual(['1.1 (timeline): a timeline takes at most seven stops, not 8; use grid, or fewer stops']);
  });

  it('say how many letters a stop has room for', () => {
    const long = 'Hire and train the whole international customer success department';
    const [issue, ...others] = only(`items: ${long}, Build, Test, Launch, Learn`);
    expect(others).toEqual([]);
    const most = Number(/^1\.1 \(timeline\): "Hire .*" is too long for a stop of 5; at most (\d+) letters$/.exec(issue ?? '')?.[1]);
    expect(most).toBeGreaterThan(25);
    expect(most).toBeLessThan(long.length);
    // A caption has a limit of its own, which seven stops do not have room for.
    expect(only('items: Hire — Customers everywhere get their answers, B, C, D, E, F, G')).toEqual([expect.stringMatching(/^1\.1 \(timeline\): the caption of "Hire" is too long for a stop of 7; at most \d+ letters$/)]);
    expect(only(`items: Hire — ${long}, Build, Test, Launch, Learn`)).toEqual([expect.stringMatching(/the caption of "Hire" has \d+ letters/)]);
  });

  it('name both pictures of a card in a row that becomes a stop', () => {
    const issues = issuesOf(`layout: row\nitems: Hire, Ship\n${TOGETHER}`, 'layout: timeline\nitems: Hire, Ship\nsay: B.');
    expect(issues).toEqual(['Hire', 'Ship'].map((label) => `1.2: "${label}" is icon-label in 1.1 and can't become a stop of a timeline while it stays on screen; show it in a timeline in both, or let it leave first`));
    const back = issuesOf(`layout: timeline\nitems: Hire, Ship\n${TOGETHER}`, 'layout: row\nitems: Hire, Legal\nsay: B.');
    expect(back).toEqual([`1.2: "Hire" is a stop of a timeline in 1.1 and can't become icon-label while it stays on screen; show it in a timeline in both, or let it leave first`]);
  });

  it('do not come for a label that left in between', () => {
    const { pictures, issues } = castSpec(specOf(`layout: row\nitems: Hire, Ship\n${TOGETHER}`, 'items: Pause\nsay: B.', 'layout: timeline\nitems: Hire, Ship\nsay: C. / D.'));
    expect(issues).toEqual([]);
    expect(pictures.flat()[2]!.items.map(({ drawn }) => drawn)).toEqual(['stop', 'stop']);
  });
});
