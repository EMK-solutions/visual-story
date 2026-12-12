import { describe, expect, it } from 'vitest';
import { castSpec } from '../verbs/spec-cast';
import { chipWidth } from '../verbs/card-marks';
import { STATUS_WORDS } from '../verbs/features/status';
import { boxesOf, issuesOf, keysOf, specOf } from './spec-helpers';
import { midX, midY } from './place-helpers';

const four = 'Network (cloud, done), Databases (database, blocked, warning), Applications (app-window, in-progress), Security review (shield, todo)';

describe('a status on an item', () => {
  it('kl4-05: four states in a list, each with its word', () => {
    const { keys: [key], contentOf } = keysOf(`layout: column\nitems: ${four}\nsay: A. / B. / C. / D.`);
    const words = ['network-flag', 'databases-flag', 'applications-flag', 'security-review-flag'].map((id) => contentOf(id));
    expect(words.map((content) => content.kind === 'chip' && content.text)).toEqual(['Done', 'Blocked', 'In progress', 'To do']);
    expect(words.map((content) => content.kind === 'chip' && content.sizedBy)).toEqual(['box', 'box', 'box', 'box']);
    expect(words.map((content) => content.kind === 'chip' && content.icon)).toEqual(['lucide:circle-check', 'lucide:flag', 'lucide:circle-dot', 'lucide:circle']);
    // The item keeps its own icon and tone; a warning item has the flag in that tone.
    expect(contentOf('network')).toMatchObject({ kind: 'card', flagId: 'network-flag' });
    expect(key!.shown['databases-flag']).toBeDefined();
  });

  it('gives the chip the icon and tone of its state, and a flag in the tone of a warning item', () => {
    const { elements } = keysOf(`layout: column\nitems: ${four}\nsay: A. / B. / C. / D.`);
    const flags = Object.fromEntries(['network', 'databases', 'applications', 'security-review'].map((id) => [id, elements.find((element) => element.id === `${id}-flag`)?.tone]));
    expect(flags).toEqual({ network: 'positive', databases: 'warning', applications: 'primary', 'security-review': 'neutral' });
  });

  it('is blue for what is under way and red for what is blocked', () => {
    const { elements } = keysOf('layout: column\nitems: Apps (app-window, in-progress), Data (database, blocked), Mail (mail, in-progress, warning)\nsay: A. / B. / C.');
    expect(['apps', 'data', 'mail'].map((id) => elements.find((element) => element.id === `${id}-flag`)?.tone)).toEqual(['primary', 'negative', 'warning']);
  });

  it('is as wide as its text, icon and 20 on each side, and the widest of a list decides', () => {
    const { keys: [key], contentOf } = keysOf(`layout: column\nitems: ${four}\nsay: A. / B. / C. / D.`);
    const widest = Math.max(...Object.values(STATUS_WORDS).map(chipWidth));
    expect(chipWidth('In progress')).toBe(widest);
    for (const id of ['network', 'databases', 'applications', 'security-review']) expect(contentOf(id)).toMatchObject({ flagWidth: widest });
    const rights = ['network', 'databases', 'applications', 'security-review'].map((id) => key!.shown[id]!.x + key!.shown[id]!.width);
    const lefts = ['network', 'databases', 'applications', 'security-review'].map((id) => key!.shown[`${id}-flag`]!.x);
    expect(new Set(lefts.map(Math.round)).size).toBe(1);
    expect(new Set(rights.map(Math.round)).size).toBe(1);
    // The chip is 52 high at natural size and its type half of it.
    expect(key!.shown['network-flag']!.height / key!.shown['network']!.height).toBeCloseTo(52 / 140);
  });

  it('stands at the right end of a one-row card, in the middle of its height', () => {
    const { keys: [key] } = keysOf('layout: row\nitems: Network (cloud, done), Applications (app-window, in-progress)\nsay: A. / B.');
    const { network, 'network-flag': chip, 'network-title': title } = key!.shown;
    expect(midY(chip)).toBeCloseTo(midY(network));
    expect(chip!.x + chip!.width).toBeLessThan(network!.x + network!.width);
    expect(chip!.x).toBeGreaterThan(title!.x + title!.width - 1);
  });

  it('goes with a caption', () => {
    const { keys: [key] } = keysOf('layout: column\nitems: Network (cloud, done) — the first of four, Security review (shield)\nsay: A. / B.');
    const { 'network-title': title, 'network-caption': caption, 'network-flag': chip, network, 'security-review': other } = key!.shown;
    expect(midY(caption)).toBeGreaterThan(midY(title));
    expect(chip!.x).toBeGreaterThan(caption!.x + caption!.width - 1);
    expect(other!.height).toBeCloseTo(network!.height);
    expect(other!.width).toBeCloseTo(network!.width);
  });

  it('shares the width of a list where only some have one', () => {
    const { keys: [key] } = keysOf('layout: column\nitems: Network (cloud, done), Databases (database), Applications (app-window), Security review (shield, todo)\nsay: A. / B. / C. / D.');
    const widths = ['network', 'databases', 'applications', 'security-review'].map((id) => Math.round(key!.shown[id]!.width));
    expect(new Set(widths).size).toBe(1);
    expect(Object.keys(key!.shown).filter((id) => id.endsWith('-flag'))).toEqual(['network-flag', 'security-review-flag']);
  });

  it('stands in the middle under the label of an icon-top card, which is 56 higher', () => {
    const plain = keysOf('layout: row\nlook: icon-top\nitems: Network (cloud), Apps (app-window)\nreveal: together\nsay: A.').keys[0]!.shown;
    const { keys: [key] } = keysOf('layout: row\nlook: icon-top\nitems: Network (cloud, done), Apps (app-window)\nreveal: together\nsay: A.');
    const { network, apps, 'network-flag': chip, 'network-title': title } = key!.shown;
    expect(midX(chip)).toBeCloseTo(midX(network));
    expect(chip!.y).toBeGreaterThan(title!.y + title!.height - 1);
    expect(chip!.y + chip!.height).toBeLessThan(network!.y + network!.height);
    expect(apps!.height).toBeCloseTo(network!.height);
    expect(network!.height / plain['network']!.height).toBeCloseTo((268 + 56) / 268, 1);
    // It is lighter than the label: its type is 22 px beside one of 33.
    expect((chip!.height * 0.5) / (title!.height * 0.52)).toBeCloseTo(22 / 33.28);
  });

  it('goes under label and caption of an icon-top card', () => {
    const { keys: [key] } = keysOf('layout: row\nlook: icon-top\nitems: Network (cloud, done) — first, Apps (app-window — second, todo)\nreveal: together\nsay: A.'.replace('Apps (app-window — second, todo)', 'Apps (app-window, todo) — second'));
    const { 'network-caption': caption, 'network-flag': chip } = key!.shown;
    expect(chip!.y).toBeGreaterThan(caption!.y + caption!.height - 1);
  });

  it('turns a text into a card, with the chip at the right end', () => {
    const { keys: [key], contentOf } = keysOf('layout: column\nlook: text\nitems: Network (done), Databases, Applications (in-progress)\nreveal: together\nsay: A.');
    expect(contentOf('network')).toMatchObject({ kind: 'card', variant: 'text', flagId: 'network-flag' });
    const { network, databases, 'network-title': title, 'network-flag': chip } = key!.shown;
    expect(chip!.x).toBeGreaterThan(title!.x + title!.width - 1);
    expect(databases!.width).toBeCloseTo(network!.width);
    expect(Object.keys(key!.shown).filter((id) => id.endsWith('-flag')).sort()).toEqual(['applications-flag', 'network-flag']);
  });

  it.each(['icon', 'icon-bare'])('is not drawn where only the icon shows (%s)', (look) => {
    const { keys } = keysOf(`layout: row\nlook: ${look}\nitems: Network (cloud, done), Tom (user)\nreveal: together\nsay: A.`, 'layout: row\nlook: icon-label\nitems: Network, Tom\nsay: B.');
    expect(keys.map(({ shown }) => Object.keys(shown).some((id) => id.endsWith('flag')))).toEqual([false, true]);
  });

  it('is refused in a box, in what a box holds and in the title; nothing says why in other words', () => {
    expect(issuesOf('title: Plan (done)\nlayout: row\nlook: container\nitems: Sales (done) [Leads (todo)], Ops\nreveal: together\nsay: Hi')).toEqual([
      '1.1 (row): "Sales" can\'t have a status, as it is a box with sub-items; leave the status out',
      '1.1 (row): "Leads" can\'t have a status in a box; use look icon-label, icon-top or text',
      '1.1 (row): "Plan" can\'t have a status in the title; leave it out, or list it in items',
    ]);
  });

  it('holds for the whole story', () => {
    expect(issuesOf('items: Pay (cash, done)\nsay: x', 'items: Pay (cash, todo)\nsay: x')).toContain('1.2: "Pay" had the status "done" in 1.1, not "todo"; a status holds for the whole story');
  });
});

describe('a status an item gets later', () => {
  const LOOKS = ['icon-label', 'icon-top', 'text'];
  const first = (look: string) => `layout: row\nlook: ${look}\nitems: Assembly (cog), Painting (paintbrush), Packaging (package)\nsay: A. / B. / C.`;
  const recap = (look: string, say: string, via = '') => `${via}layout: row\nlook: ${look}\nitems: Assembly (cog, done), Painting (paintbrush, in-progress), Packaging (package, todo)\nsay: ${say}`;

  it.each(LOOKS)('has a line for each, and the picture before keeps its boxes (%s)', (look) => {
    const before = keysOf(first(look));
    const { keys, script } = keysOf(first(look), recap(look, 'Done. / Going. / Not yet.'));
    const ids = ['assembly', 'painting', 'packaging'];
    // A text that gets a chip has its words in a part of its own, in the same box.
    expect(ids.map((id) => boxesOf(keys[0]!.shown)[id])).toEqual(ids.map((id) => boxesOf(before.keys[0]!.shown)[id]));
    expect(Object.keys(keys[0]!.shown).filter((id) => id.endsWith('flag'))).toEqual([]);
    expect(Object.keys(keys[1]!.shown).filter((id) => id.endsWith('flag'))).toEqual(ids.map((id) => `${id}-flag`));
    expect(script.scenes[0]!.steps.at(-1)).toMatchObject({ reveal: 'one-by-one', picture: { body: { inside: { assembly: ['assembly-flag'] } } } });
  });

  it('is named by its word in the messages', () => {
    expect(issuesOf(first('icon-top'), recap('icon-top', 'Done. / Going.'))).toEqual(['1.2 (row): 2 say lines for 3 new items; write a short spoken sentence about each, in this order: "Done", "In progress", "To do"']);
    expect(issuesOf(first('icon-top'), recap('icon-top', 'All of them.'))).toEqual([]);
    const picture = castSpec(specOf(first('icon-top'), recap('icon-top', 'x'))).pictures[0]![1]!;
    expect(picture.unitLabels).toEqual(['Done', 'In progress', 'To do']);
    expect(picture.units).toEqual(['assembly-flag', 'painting-flag', 'packaging-flag']);
  });

  it('may come together with a caption', () => {
    const { keys } = keysOf(first('icon-top'), 'layout: row\nlook: icon-top\nitems: Assembly (cog, done) — busy, Painting, Packaging\nsay: Busy and done.');
    expect(Object.keys(keys[1]!.shown).filter((id) => /caption|flag/.test(id)).sort()).toEqual(['assembly-caption', 'assembly-flag']);
  });

  it('moves with its card into the title, into a zoom and back', () => {
    const { keys } = keysOf(recap('icon-label', 'A. / B. / C.'), 'via: zoom into Assembly\nsay: Closer.', 'via: back\nsay: Back.', 'title: Assembly\nlayout: row\nitems: Painting, Packaging\nsay: Again.');
    const flags = keys.map(({ shown }) => Object.keys(shown).filter((id) => id.endsWith('flag')));
    // The zoom shows its card with its chip, and the way back and the title bring them all.
    expect(flags[0]).toHaveLength(3);
    expect(flags[1]).toEqual(['assembly-flag']);
    expect(flags.at(-1)).toHaveLength(3);
  });

  it('is kept when the item comes back after a zoom without it', () => {
    const { keys } = keysOf(first('icon-label'), 'via: zoom into Assembly\nitems: Assembly (cog, done)\nsay: Done.', 'via: back\nlayout: row\nitems: Painting, Assembly, Packaging\nsay: Back.');
    expect(keys.map(({ shown }) => 'assembly-flag' in shown)).toEqual([false, true, false]);
  });
});
