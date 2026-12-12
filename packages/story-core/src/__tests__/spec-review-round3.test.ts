import { describe, expect, it } from 'vitest';
import { crowdedSnapshots } from '../lint';
import { keySnapshotGroups, storylineOutline } from '../outline';
import { parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import { resolveWorldStates } from '../nesting';
import type { ElementState, Project } from '../types';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { castSpec } from '../verbs/spec-cast';
import { otherShapes, pictureChanges } from '../verbs/spec-compare';
import type { CastPicture } from '../verbs/spec-cast';
import { onFrame } from './camera-helpers';

/** One key snapshot: its fields after " / ", then its say lines. */
type Picture = [fields: string, ...say: string[]];
const FRAME = { x: 0, y: 0, width: 1920, height: 1080 };

function specOf(...pictures: Picture[]): StoryboardSpec {
  const body = pictures.map(([fields, ...say]) => `### Key snapshot\n${fields.split(' / ').map((line) => `- ${line}`).join('\n')}\n- say:\n${say.map((line) => `  - ${line}`).join('\n')}`);
  const parsed = parseStoryboardSpec(`# T\n## S\n${body.join('\n')}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

function compiled(...pictures: Picture[]): Project {
  const result = compileStoryboardSpec(specOf(...pictures));
  if (!result.ok) throw new Error(result.issues.join('\n'));
  expect(crowdedSnapshots(result.project)).toEqual([]);
  return result.project;
}
const issuesOf = (...pictures: Picture[]): string[] => compileStoryboardSpec(specOf(...pictures)).issues;

/** The boxes on the frame that a key snapshot shows, by id. */
function shown(project: Project, index: number): Record<string, Pick<ElementState, 'x' | 'y' | 'width' | 'height'>> {
  const key = storylineOutline(project).scenes.flatMap((scene) => keySnapshotGroups(scene))[index]?.key;
  const still = project.story.snapshots.find(({ id }) => id === key?.snapshotId);
  if (!still) throw new Error(`no key snapshot ${index}`);
  const boxes = Object.entries(resolveWorldStates(project.story.elements, still.states)).filter(([, box]) => box.opacity > 0.01);
  return Object.fromEntries(boxes.map(([id, box]) => [id, onFrame(box, still.camera ?? FRAME)]));
}

const DESKS: Picture = ['layout: row / items: Sales (tag) [Inbound (phone), Outbound (mail)], Support (star) [Chat, Mail] / reveal: together', 'Two teams.'];

describe('a zoom into a box that opens one of its items', () => {
  const TEAMS: Picture = ['via: zoom into Sales / layout: row / items: Inbound [Anna, Ben], Outbound [Chloe, David] / reveal: together', 'Who is who.'];

  it('leaves the overview as it was', () => {
    expect(shown(compiled(DESKS, TEAMS), 0)).toEqual(shown(compiled(DESKS), 0));
    const three: Picture = ['layout: row / items: Hospital [Emergency, Surgery, Children], Clinic [Dentist, Eye care] / reveal: together', 'Two houses.'];
    const inside: Picture = ['via: zoom into Hospital / layout: row / items: Emergency [Anna, Ben], Surgery [Chloe, David], Children [Eve, Finn] / reveal: together', 'The wards.'];
    expect(shown(compiled(three, inside), 0)).toEqual(shown(compiled(three), 0));
  });

  it('does so when the items take another look there', () => {
    for (const look of ['icon-top', 'icon-bare', 'box']) {
      const zoomed: Picture = [`via: zoom into Sales / layout: row / items: Inbound, Outbound / look: ${look} / reveal: together`, 'Inside.'];
      expect(shown(compiled(DESKS, zoomed, ['via: back', 'All.']), 0)).toEqual(shown(compiled(DESKS), 0));
    }
  });

  it('gives the items the icon they have in the box', () => {
    const project = compiled(DESKS, TEAMS);
    expect(Object.keys(shown(project, 1))).toEqual(expect.arrayContaining(['inbound-2-icon', 'outbound-2-icon']));
  });

  it('keeps the items themselves when they look the same', () => {
    const project = compiled(DESKS, ['via: zoom into Sales / layout: row / items: Inbound, Outbound / reveal: together', 'Inside.']);
    expect(Object.keys(shown(project, 1))).toEqual(expect.arrayContaining(['inbound', 'outbound']));
  });
});

it('a zoom does not change the type size of the list it zooms into', () => {
  const list: Picture = ['layout: column / items: Sales, Support, Growth / look: text / reveal: together', 'Three teams.'];
  for (const layout of ['row', 'sidebar / main: Sales']) {
    const zoomed: Picture = [`via: zoom into Sales / layout: ${layout} / items: Anna, Ben / reveal: together`, 'Inside.'];
    expect(shown(compiled(list, zoomed), 0)).toEqual(shown(compiled(list), 0));
  }
});

describe('what a comparison of two pictures sees', () => {
  const first = (...pictures: Picture[]): CastPicture => castSpec(specOf(...pictures)).pictures[0]?.[0] as CastPicture;

  it('sub-items that are drawn in another way', () => {
    const before = first(DESKS);
    const picture = before.items[0];
    const after: CastPicture = { ...before, items: before.items.map((item) => (item === picture ? { ...item, holdsDrawn: ['box', ...item.holdsDrawn.slice(1)] } : item)) };
    expect(pictureChanges(before, after)).toEqual(['items']);
    expect(otherShapes(before, after)).toEqual(['Inbound']);
  });

  it('nothing in a list when a later key snapshot shows one of its texts large', () => {
    const list: Picture = ['layout: column / items: Sales, Support / look: text / reveal: together', 'Teams.'];
    const row: Picture = ['layout: row / items: Sales, Growth / reveal: together', 'Growth.'];
    expect(pictureChanges(first(list), first(list, row))).toEqual([]);
  });
});

it('others: keep keeps the items a zoom took out of their box', () => {
  const project = compiled(
    ['layout: row / items: Sales [Inbound, Outbound], Support [Chat, Mail] / reveal: together', 'Teams.'],
    ['via: zoom into Sales / layout: column / items: Inbound, Outbound / size: small / reveal: together', 'Inside.'],
    ['title: Sales / layout: grid / items: Goals / at: Goals bottom-right / size: small / others: keep', 'Goals.'],
  );
  expect(Object.keys(shown(project, 2))).toEqual(expect.arrayContaining(['goals', 'inbound', 'outbound']));
});

describe('a zoom into a box with the box at the side', () => {
  it('shows the box as its label next to what it holds', () => {
    const project = compiled(DESKS, ['via: zoom into Sales / layout: sidebar / main: Sales / items: Inbound, Outbound / reveal: together', 'Inside.']);
    const picture = shown(project, 1);
    expect(Object.keys(picture).sort()).toEqual(['inbound', 'inbound-icon', 'inbound-title', 'outbound', 'outbound-icon', 'outbound-title', 'sales-title']);
    expect((picture['sales-title']?.x ?? 1)).toBeLessThan(picture.inbound?.x ?? 0);
  });

  it('refuses an item next to its box, when the box shows what it holds', () => {
    expect(issuesOf(DESKS, ['via: zoom into Sales / layout: row / items: Inbound, Sales / look: box / reveal: together', 'Inside.'])[0]).toContain('"Inbound" is inside "Sales"');
  });

  it('still refuses a box that is asked for as a box', () => {
    expect(issuesOf(DESKS, ['via: zoom into Sales / layout: sidebar / main: Sales / main-look: box / items: Inbound / reveal: together', 'Inside.'])[0]).toContain('is inside "Sales"');
  });
});

describe('back without items', () => {
  const ROW: Picture = ['items: Sales (tag), Support (star) / reveal: together', 'Teams.'];
  const ZOOM: Picture = ['via: zoom into Sales', 'Sales.'];

  it('says which fields it does not act on', () => {
    expect(issuesOf(ROW, ZOOM, ['via: back / size: large / look: icon-top / title: Sales', 'All.'])).toEqual([
      '1.3 (back): "title", "look", "size" do nothing in a back without items, which shows 1.1 as it was; list the whole picture with the change, or leave them out',
    ]);
  });

  it('takes those that say what the picture is', () => {
    expect(issuesOf(['title: Teams / items: Sales (tag), Support (star) / look: icon-top / reveal: together', 'Teams.'], ZOOM, ['via: back / title: Teams / look: icon-top', 'All.'])).toEqual([]);
  });
});

it('a picture tried alone does not name what is inside a box it does not show', () => {
  const issues = issuesOf(
    DESKS,
    ['via: zoom into Sales / layout: row / items: Inbound [Anna, Ben], Outbound [Chloe] / reveal: together', 'People.'],
    [`layout: row / items: ${Array.from({ length: 14 }, (_, index) => `A rather long name ${index}`).join(', ')} / reveal: together`, 'Many.'],
    ['layout: row / items: Plan, Build / reveal: together', 'Plan.'],
  );
  expect(issues).toHaveLength(1);
  expect(issues[0]).toMatch(/^1\.3 \(row\): 14 items do not fit/);
});
