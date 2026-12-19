import { describe, expect, it } from 'vitest';
import answer from '../../../../apps/story/frame-areas/fa-launch-review.answer.json';
import words from '../../../../apps/story/frame-areas/fa-launch-review.narration.md?raw';
import { assembleFreeScene, freeSegments } from '../free/assemble';
import { assembleFreeStory } from '../free/story';
import { withTextEdits } from '../free/text-fields';

/** TM P8.10, D9: the faults of panels say how to make a panel larger, word for word. */

type Json = Record<string, unknown>;

const key = (id: string, extra: Json): Json => ({ id, title: id, kind: 'key', states: {}, ...extra });

function faultsOf(elements: Json[], snapshots: Json[]): string[] {
  const segments = snapshots.map((_, index) => ({ id: `s${index + 1}`, text: `Picture ${index + 1}.` }));
  const beats = snapshots.map((snapshot, index) => ({ id: `b${index + 1}`, snapshotId: String(snapshot.id), speechSegmentId: `s${index + 1}` }));
  const transitions = snapshots.slice(1).map((snapshot, index) => ({ id: `t${index + 1}`, fromSnapshotId: String(snapshots[index]?.id), toSnapshotId: String(snapshot.id), durationSeconds: 1, ease: 'settle' }));
  const { project, faults } = assembleFreeStory({ elements, snapshots, scenes: [{ id: 'main', title: 'Panels', beats }], transitions }, segments, 'panels');
  expect(project).not.toBeNull();
  return faults;
}
const centre = (ids: string[], size = 1): Json => key('p1', { areas: { template: 'main' }, contents: { main: { arrange: 'center', ids, size } } });
const panel = (id: string, type: string, children: Json[]): Json => ({ id, tone: 'primary', content: { kind: 'panel', type, width: 600, height: 400, paper: 'dark', children } });
const title = (id: string, text: string, box: Json): Json => ({ id, content: { kind: 'text', text, style: 'title', align: 'center' }, box });
const LONG_TEXT = 'Each region sent its numbers on time. Two of them grew faster than planned, one held steady, and one fell behind because a large customer moved its orders to the spring. The plan for the next quarter keeps the targets and adds one more person in the north.';

/** The one fault that starts with `start`. */
const lineOf = (faults: readonly string[], start: string): string | undefined => faults.find((fault) => fault.startsWith(start));

const CUT_ADVICE = 'Make its box that wide, lower its box, or say it in fewer words.';
const IN_PANEL = ` On a panel, the text's box is in the panel's units: widen it or lower it there, give the panel "sizing": { "width": "hug" } (or the type "badge") to let it grow to fit, up to its cell, or say it in fewer words.`;
const IN_COMPACT = ' A panel drawn small is one row in its area: shorten its first text to 1–3 words, or give the area more room.';
const BODY_ADVICE = 'Give its box more height or width (a body keeps its letter size), or say it in fewer words.';
const BODY_IN_PANEL = ' In a panel, the types "card", "bar" and "note" grow to fit it, up to their cell; or give the panel "sizing": { "height": "hug" }.';
const IN_FULL_PANEL = " Its panel cannot grow wider in its place, and a larger cell of the same shape scales its letters with it: in the panel's units, lower the text's box or widen it, or say it in fewer words.";
const IN_WIDE_CELL = " Its panel cannot grow wider in its place, and a larger cell of the same shape scales its letters with it: in the panel's units, lower the text's box or widen it, give the panel a wider cell of the same height (its width follows its cell), or say it in fewer words.";
const IN_DIAGRAM = " Its panel is placed by its diagram, which sets its box in the shape of its units: in the panel's units, lower the text's box or widen it, or say it in fewer words.";
const IN_OWN_BOX = " Its panel is placed by its own box, and a larger box scales its letters with it: in the panel's units, lower the text's box or widen it, give the panel a box wider for its height, or say it in fewer words.";
const BODY_IN_OWN_BOX = ' Its panel is placed by its own box: give it a larger box, or say it in fewer words.';
const BODY_IN_FULL_PANEL = ' Its panel cannot grow taller in its place: give it a larger cell (a larger area, fewer panels beside it), or say it in fewer words.';
const BODY_BOX = { x: 40, y: 40, width: 920, height: 120 };
const notePanel = (type: string, text = LONG_TEXT): Json => ({ id: 'n', tone: 'neutral', content: { kind: 'panel', type, width: 1000, height: 300, paper: 'dark', children: [{ id: 'n-words', content: { kind: 'text', text, style: 'body', align: 'left' }, box: BODY_BOX }] } });
/** A picture without areas that places `t` by its own box. */
const ownBox = (height: number): Json => key('p1', { states: { t: { x: 100, y: 100, width: 800, height, opacity: 1 } } });

describe('the faults of panels say how (D9)', () => {
  it('a label too small in a panel: its units are not its size on screen', () => {
    const faults = faultsOf([panel('a', 'card', [title('a-name', 'Go', { x: 20, y: 190, width: 560, height: 20 })])], [centre(['a'])]);
    expect(lineOf(faults, 'Picture "p1": labels in panels')).toBe(
      `Picture "p1": labels in panels too small to read: "a-name" (46). A text in a panel must be at least 56 high as seen. A panel's "width" and "height" are its units, not its size on screen: give it a larger cell (a larger area, fewer panels beside it, a closer camera), or give the text a taller box in the panel's units.`,
    );
  });

  it('a label cut in a panel: widen it in the units, or let the panel grow', () => {
    const faults = faultsOf([panel('a', 'tile', [title('a-name', 'Team leads in every region we serve today and the partners', { x: 200, y: 150, width: 200, height: 100 })])], [centre(['a'])]);
    expect(lineOf(faults, 'Picture "p1": text cut off')).toBe(`Picture "p1": text cut off with "…": "a-name" (2505) (the width it needs at its height).${IN_PANEL}`);
  });

  it('a label cut in a card that fills its cell in a spread row: in its units or fewer words, no hug and no larger cell (P8.fix B2, P8.fix2)', () => {
    const name = 'Team leads in every region we serve today and the partners';
    const cards = ['a', 'b', 'c'].map((id) => panel(id, 'card', [title(`${id}-name`, id === 'a' ? name : 'North', { x: 20, y: 150, width: 560, height: 100 })]));
    const faults = faultsOf(cards, [key('p1', { areas: { template: 'main' }, contents: { main: { arrange: 'row', ids: ['a', 'b', 'c'] } } })]);
    const line = lineOf(faults, 'Picture "p1": text cut off');
    expect(line?.startsWith('Picture "p1": text cut off with "…": "a-name" (')).toBe(true);
    expect(line?.endsWith(`(the width it needs at its height).${IN_FULL_PANEL}`)).toBe(true);
  });

  it('a label cut in a badge that grew to its cell: its width follows its cell, so a wider cell of the same height (P8.fix2)', () => {
    const name = 'Team leads in every region we serve today, and the partners who work with each of them across the world';
    const faults = faultsOf([panel('a', 'badge', [title('a-name', name, { x: 20, y: 150, width: 560, height: 100 })])], [centre(['a'])]);
    expect(lineOf(faults, 'Picture "p1": text cut off')?.endsWith(`(the width it needs at its height).${IN_WIDE_CELL}`)).toBe(true);
  });

  it('a label cut in a panel placed by its own box: a box wider for its height, never a cell (P8.fix2)', () => {
    const name = 'Team leads in every region we serve today and the partners';
    const own = key('p1', { states: { a: { x: 100, y: 100, width: 600, height: 400, opacity: 1 } } });
    const faults = faultsOf([panel('a', 'tile', [title('a-name', name, { x: 200, y: 150, width: 200, height: 100 })])], [own]);
    const line = lineOf(faults, 'Picture "p1": text cut off');
    expect(line?.endsWith(`(the width it needs at its height).${IN_OWN_BOX}`)).toBe(true);
    expect(line?.includes('cell')).toBe(false);
  });

  it('the 50-letter name in Launch review: where the card fills its cell, in its units or fewer words (P8.fix B2, P8.fix2)', () => {
    const { faults } = assembleFreeStory(withTextEdits(answer, { 'elements/#audience/with/name': 'Audience, partners and team leads in every region!' }), freeSegments(words), 'fa-launch-review');
    const cut = faults.filter((fault) => fault.includes('text cut off') && fault.includes('"audience--name"'));
    expect(cut.length).toBeGreaterThan(0);
    expect(cut.every((fault) => !fault.includes('"hug"'))).toBe(true);
    expect(cut.some((fault) => fault.endsWith(`height).${IN_FULL_PANEL}`) || fault.endsWith(`height).${IN_FULL_PANEL}${IN_COMPACT}`))).toBe(true);
  });

  it('a label cut in a diagram item: in its units or fewer words, never a box the diagram computes (P8.fix3)', () => {
    const name = 'Team leads in every region we serve today and the partners';
    const cards = ['a', 'b', 'c'].map((id) => panel(id, 'card', [title(`${id}-name`, id === 'a' ? name : 'North', { x: 20, y: 150, width: 560, height: 100 })]));
    const faults = faultsOf(cards, [key('p1', { areas: { template: 'main' }, contents: { main: { diagram: 'timeline', ids: ['a', 'b', 'c'] } } })]);
    expect(lineOf(faults, 'Picture "p1": text cut off')?.endsWith(`(the width it needs at its height).${IN_DIAGRAM}`)).toBe(true);
  });

  it('a label cut in a panel whose box `states` writes over its cell: the advice of its own box (P8.fix3)', () => {
    const name = 'Team leads in every region we serve today and the partners';
    const cards = ['a', 'b'].map((id) => panel(id, 'card', [title(`${id}-name`, id === 'a' ? name : 'North', { x: 20, y: 150, width: 560, height: 100 })]));
    const written = key('p1', { areas: { template: 'main' }, contents: { main: { arrange: 'row', ids: ['a', 'b'] } }, states: { a: { x: 100, y: 100, width: 600, height: 300, opacity: 1 } } });
    expect(lineOf(faultsOf(cards, [written]), 'Picture "p1": text cut off')?.endsWith(`(the width it needs at its height).${IN_OWN_BOX}`)).toBe(true);
  });

  it('a cut on a panel and a cut title: each sentence once, the generic one for the title (P8.fix3)', () => {
    const name = 'Team leads in every region we serve today and the partners';
    const text = 'Team leads in every region we serve today and the partners who work with each of them, across the world';
    const faults = faultsOf([panel('a', 'tile', [title('a-name', name, { x: 200, y: 150, width: 200, height: 100 })]), { id: 't', content: { kind: 'text', text, style: 'title' } }], [key('p1', { areas: { template: 'main' }, contents: { main: { arrange: 'column', ids: ['a', 't'] } } })]);
    const line = lineOf(faults, 'Picture "p1": text cut off');
    expect(line?.split(CUT_ADVICE).length).toBe(2);
    expect(line?.endsWith(`${CUT_ADVICE}${IN_PANEL}`)).toBe(true);
  });

  it('a top-level title cut: no panel sentence', () => {
    const text = 'Team leads in every region we serve today and the partners who work with each of them, across the world';
    const faults = faultsOf([{ id: 't', content: { kind: 'text', text, style: 'title' } }], [ownBox(100)]);
    expect(lineOf(faults, 'Picture "p1": text cut off')).toBe(`Picture "p1": text cut off with "…": "t" (2787) (the width it needs at its height). ${CUT_ADVICE}`);
  });

  it('a name cut in a panel drawn small: one row, a shorter first text', () => {
    const { faults } = assembleFreeStory(withTextEdits(answer, { 'elements/#audience/with/name': 'Audience and partners' }), freeSegments(words), 'fa-launch-review');
    expect(lineOf(faults, 'Picture "Audience": text cut off')).toBe(`Picture "Audience": text cut off with "…": "audience--name" (324) (the width it needs at its height).${IN_COMPACT}`);
  });

  it('an icon below 64 on a panel drawn small: the area needs more room', () => {
    const topic = (id: string): Json => ({
      id,
      tone: 'primary',
      content: { kind: 'panel', type: 'card', width: 400, height: 300, paper: 'dark', children: [
        { id: `${id}-icon`, content: { kind: 'icon', icon: 'lucide:users', shape: 'rounded' }, box: { x: 130, y: 20, width: 140, height: 140 } },
        { id: `${id}-name`, content: { kind: 'text', text: 'Team', style: 'title', align: 'center' }, box: { x: 20, y: 170, width: 360, height: 70 } },
      ] },
    });
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const scene = {
      title: 'Teams',
      elements: ids.map(topic),
      snapshots: [key('p1', { areas: { template: 'main' }, contents: { main: { arrange: 'grid', ids } } }), key('p2', { areas: { template: 'nav-main' }, contents: { nav: { arrange: 'column', ids } } })],
      beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }, { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2' }],
      transitions: [{ id: 't1', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1, ease: 'settle' }],
    };
    const { faults } = assembleFreeScene(scene, [{ id: 's1', text: 'One.' }, { id: 's2', text: 'Two.' }], 'teams');
    const line = lineOf(faults, 'Picture "p2": panels drawn small');
    expect(line).toMatch(/^Picture "p2": panels drawn small too small for their icons: ("[a-h]" \(\d+\)(, )?){8} \(the icon's size as seen\)\. /);
    expect(line?.endsWith(` (the icon's size as seen). A panel drawn small is one row, 110 high, in its area: give the area more room (taller or wider, fewer panels in it), so each icon is at least 64 across.`)).toBe(true);
    expect(faults.some((fault) => fault.includes('compact'))).toBe(false);
  });

  it('a body cut in a tile: the types that grow for it', () => {
    const faults = faultsOf([notePanel('tile')], [centre(['n'], 0.6)]);
    expect(lineOf(faults, 'Picture "p1": body text')).toBe(`Picture "p1": body text longer than its box, 3 of its 5 lines fit: "n-words". ${BODY_ADVICE}${BODY_IN_PANEL}`);
  });

  it('a body cut in a note that grew to its cell: a larger cell, no hug (P8.fix B2)', () => {
    const below = { id: 'f', content: { kind: 'text', text: 'Below', style: 'title' } };
    // An `auto` row takes at most half the frame: the note grows to it (the plain rule, P8.fix2), and twice the words still need two lines more.
    const faults = faultsOf([notePanel('note', `${LONG_TEXT} ${LONG_TEXT}`), below], [key('p1', { areas: { template: ['top', 'bottom'], rows: ['auto', '1fr'] }, contents: { top: { arrange: 'center', ids: ['n'] }, bottom: { ids: ['f'] } } })]);
    expect(lineOf(faults, 'Picture "p1": body text')?.endsWith(`${BODY_ADVICE}${BODY_IN_FULL_PANEL}`)).toBe(true);
  });

  it('a body cut in a note placed by its own box: a larger box (P8.fix2)', () => {
    const own = key('p1', { states: { n: { x: 100, y: 100, width: 1000, height: 300, opacity: 1 } } });
    expect(lineOf(faultsOf([notePanel('note')], [own]), 'Picture "p1": body text')?.endsWith(`${BODY_ADVICE}${BODY_IN_OWN_BOX}`)).toBe(true);
  });

  it('a top-level body cut: no panel sentence', () => {
    const faults = faultsOf([{ id: 't', content: { kind: 'text', text: LONG_TEXT, style: 'body' } }], [ownBox(100)]);
    expect(lineOf(faults, 'Picture "p1": body text')).toBe(`Picture "p1": body text longer than its box, 2 of its 6 lines fit: "t". ${BODY_ADVICE}`);
  });
});
