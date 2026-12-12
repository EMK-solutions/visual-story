import { describe, expect, it } from 'vitest';
import { crowdedSnapshots } from '../lint';
import { resolveWorldStates } from '../nesting';
import { keySnapshotGroups, storylineOutline, type OutlineBeat } from '../outline';
import { parseStoryboardSpec } from '../storyboard-spec';
import { silences as silencesOver } from '../motion-lint';
import { resolveTimeline, stateAt } from '../timeline';
import type { ElementState, Project, Snapshot } from '../types';
import { compileStoryboardSpec, type SpecCompileResult } from '../verbs/from-spec';
import { onFrame, silenceFrom } from './camera-helpers';

/** One key snapshot: its fields, one per line or after " / ", then its say lines. */
type Picture = [fields: string, ...say: string[]];
const SCENE = 'scene';
const FRAME = { x: 0, y: 0, width: 1920, height: 1080 };

function result(...pictures: Array<Picture | typeof SCENE>): SpecCompileResult {
  const body = pictures.map((each) => (each === SCENE ? '## More' : `### Key snapshot\n${each[0].split(' / ').map((line) => `- ${line}`).join('\n')}\n- say:\n${each.slice(1).map((line) => `  - ${line}`).join('\n')}`));
  const parsed = parseStoryboardSpec(`# T\n## S\n${body.join('\n')}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return compileStoryboardSpec(parsed.spec);
}

interface Story {
  project: Project;
  keys: OutlineBeat[];
  steps: Array<Record<string, unknown>>;
}

function story(...pictures: Array<Picture | typeof SCENE>): Story {
  const compiled = result(...pictures);
  if (!compiled.ok) throw new Error(compiled.issues.join('\n'));
  expect(crowdedSnapshots(compiled.project)).toEqual([]);
  const keys = storylineOutline(compiled.project).scenes.flatMap((scene) => keySnapshotGroups(scene)).map(({ key }) => key);
  expect(keys).toHaveLength(pictures.filter((each) => each !== SCENE).length);
  return { project: compiled.project, keys, steps: compiled.script.scenes.flatMap((scene) => scene.steps) as unknown as Story['steps'] };
}

const issuesOf = (...pictures: Array<Picture | typeof SCENE>): string[] => result(...pictures).issues;

const stillOf = ({ project, keys }: Story, index: number): Snapshot => project.story.snapshots.find(({ id }) => id === keys[index]?.snapshotId) as Snapshot;

/** What a key snapshot shows on the frame, as shares of the view, by element id. Parts of a card are left out. */
function shown(of: Story, index: number): Record<string, Pick<ElementState, 'x' | 'y' | 'width' | 'height'>> {
  const { project } = of;
  const still = stillOf(of, index);
  const camera = still.camera ?? FRAME;
  const parts = /-(icon|title)$/;
  const boxes = Object.entries(resolveWorldStates(project.story.elements, still.states)).filter(([, box]) => box.opacity > 0.01).map(([id, box]) => [id, onFrame(box, camera)] as const);
  const inView = boxes.filter(([, { x, y, width, height }]) => x < 1 && y < 1 && x + width > 0 && y + height > 0);
  // A card that shows only a part stands for itself.
  return Object.fromEntries(inView.map(([id, box]) => [id.replace(parts, ''), box] as const).reverse());
}
const ids = (of: Story, index: number): string[] => Object.keys(shown(of, index)).sort();

const ROOMS: Picture = ['items: Arrival (star), Triage (heart), Beds (bed)', 'Arrival.', 'Triage.', 'Beds.'];
const DETAILS = 'layout: column / items: Check vitals, Route to a bay';

describe('zoom into', () => {
  it('shows the element alone and large without content', () => {
    const one = story(ROOMS, ['via: zoom into Triage', 'It sorts.']);
    expect(one.steps.slice(-2)).toMatchObject([{ verb: 'place' }, { verb: 'zoom', into: 'triage', fadeFirst: true, line: 'It sorts.' }]);
    expect(ids(one, 1)).toEqual(['triage']);
    const box = shown(one, 1).triage as ElementState;
    expect(box.x + box.width / 2).toBeCloseTo(0.5, 2);
    expect(Math.max(box.width, box.height)).toBeCloseTo(0.8, 2);
  });

  it('speaks both lines over one move when it is alone, and keeps its picture when it has to look different', () => {
    const one = story(ROOMS, ['via: zoom into Triage', 'Now triage.', 'It sorts.']);
    expect(one.steps.at(-1)).toMatchObject({ verb: 'zoom', line: 'Now triage. It sorts.' });
    const text = story(ROOMS, ['via: zoom into Triage / look: text', 'Now triage.', 'It sorts.']);
    expect(text.steps.slice(-2)).toMatchObject([{ verb: 'zoom', interim: true, line: 'Now triage.' }, { verb: 'place', lines: ['It sorts.'] }]);
  });

  it('keeps the icon beside the label of the title, unless the picture asks for text', () => {
    const top: Picture = ['items: Arrival (star), Triage (heart), Beds (bed) / look: icon-top', 'Arrival.', 'Triage.', 'Beds.'];
    const part = (of: Story, index: number, id: string): ElementState | undefined => resolveWorldStates(of.project.story.elements, stillOf(of, index).states)[id];
    for (const rooms of [ROOMS, top]) {
      for (const via of ['via: zoom into Triage / ', 'title: Triage / ']) {
        const one = story(rooms, [`${via}${DETAILS}`, 'Vitals.', 'Bay.'], [via.startsWith('via') ? 'via: back' : `${rooms[0]} / reveal: together`, 'All.']);
        const [icon, label] = [part(one, 1, 'triage-icon')!, part(one, 1, 'triage-title')!];
        expect(icon.opacity).toBe(1);
        expect(icon.x + icon.width).toBeLessThanOrEqual(label.x);
        expect(icon.y + icon.height / 2).toBeCloseTo(label.y + label.height / 2, 0);
        expect(shown(one, 2)).toEqual(shown(one, 0));
      }
    }
    const plain = story(ROOMS, [`via: zoom into Triage / look: text / ${DETAILS}`, 'Vitals.', 'Bay.']);
    expect(part(plain, 1, 'triage-icon')?.opacity ?? 0).toBe(0);
  });

  it('shows a large icon at the side when the element has one, and what main-look says when it is given', () => {
    const side = 'layout: sidebar / main: Triage / items: Check vitals, Route to a bay';
    const forms = (fields: string, rooms = ROOMS) => (story(rooms, [`via: zoom into Triage / ${fields}`, 'Vitals.', 'Bay.']).steps.at(-1)?.picture as { as?: object }).as;
    expect(forms(side)).toEqual({ triage: 'icon' });
    expect(forms(`${side} / main-look: icon-label`)).toBeUndefined();
    expect(forms(side, ['items: Arrival, Triage, Beds', 'Arrival.', 'Triage.', 'Beds.'])).toBeUndefined();
  });

  it('makes it the title over details, and the same when the spec says so', () => {
    const silent = story(ROOMS, [`via: zoom into Triage / ${DETAILS}`, 'Vitals.', 'Bay.']);
    const said = story(ROOMS, [`via: zoom into triage / title: Triage / ${DETAILS}`, 'Vitals.', 'Bay.']);
    expect(ids(silent, 1)).toEqual(['check-vitals', 'route-to-a-bay', 'triage']);
    expect(shown(said, 1)).toEqual(shown(silent, 1));
    expect((shown(silent, 1).triage as ElementState).y).toBeLessThan(0.2);
  });

  it('puts it at the left as main, and lets it leave under another title', () => {
    const aside = story(ROOMS, ['via: zoom into Triage / layout: sidebar / main: Triage / widths: 25%, 75% / items: Vitals, Bay', 'Vitals.', 'Bay.']);
    const box = shown(aside, 1).triage as ElementState;
    expect(box.x + box.width / 2).toBeLessThan(0.25);
    const other = story(ROOMS, ['via: zoom into Triage / title: Sorting / items: Vitals, Bay', 'Vitals.', 'Bay.']);
    expect(ids(other, 1)).toEqual(['bay', 'sorting', 'vitals']);
  });

  it('takes along what it lists', () => {
    const one = story(['title: Patients / items: Arrival (star), Triage (heart)', 'Arrival.', 'Triage.'], ['via: zoom into Triage / title: Patients / items: Vitals, Bay', 'Vitals.', 'Bay.']);
    expect(one.steps.find(({ verb }) => verb === 'zoom')).toMatchObject({ carry: ['patients'] });
    expect(ids(one, 1)).toEqual(['bay', 'patients', 'vitals']);
  });

  it('takes one line per new item, or one more for the move', () => {
    const say = (count: number): Picture => [`via: zoom into Triage / ${DETAILS}`, ...Array.from({ length: count }, (_, index) => `Line ${index}.`)];
    expect(issuesOf(ROOMS, say(1))).toEqual(['1.2 (column): 1 say line for 2 new items; write a short spoken sentence about each, in this order: "Check vitals", "Route to a bay". One more line may come first, for the camera move']);
    expect(story(ROOMS, say(2)).steps.at(-2)).not.toHaveProperty('line');
    expect(story(ROOMS, say(3)).steps.slice(-2)).toMatchObject([{ verb: 'zoom', line: 'Line 0.' }, { lines: ['Line 1.', 'Line 2.'] }]);
    expect(issuesOf(ROOMS, say(4))).toHaveLength(1);
  });

  it('takes one or two lines when nothing is new, or all comes together', () => {
    for (const fields of ['via: zoom into Triage', `via: zoom into Triage / ${DETAILS} / reveal: together`]) {
      story(ROOMS, [fields, 'One.']);
      story(ROOMS, [fields, 'One.', 'Two.']);
      expect(issuesOf(ROOMS, [fields, 'One.', 'Two.', 'Three.'])).toHaveLength(1);
    }
  });

  it('gives the extra line to a main that enters', () => {
    const fields = 'via: zoom into Triage / layout: sidebar / main: Nurses / items: Vitals, Bay';
    expect(story(ROOMS, [fields, 'Nurses.', 'Vitals.', 'Bay.']).steps.at(-1)).toMatchObject({ lines: ['Nurses.', 'Vitals.', 'Bay.'] });
    expect(issuesOf(ROOMS, [fields, 'Move.', 'Nurses.', 'Vitals.', 'Bay.'])).toHaveLength(1);
  });

  const BOXES: Picture = ['look: container / items: Frontend [Web, Mobile], Backend [API, Jobs]', 'Frontend.', 'Backend.'];

  it('moves into a sub-item', () => {
    const one = story(BOXES, ['via: zoom into API', 'The API.'], ['via: back', 'All.']);
    expect(ids(one, 1)).toEqual(['api']);
    expect(one.keys[2]?.snapshotId).toBe(one.keys[0]?.snapshotId);
  });

  it('keeps what a box alone holds, and lets its sub-items stand by themselves', () => {
    expect(ids(story(BOXES, ['via: zoom into Backend', 'The backend.']), 1)).toEqual(['api', 'backend', 'jobs']);
    const loose = story(BOXES, ['via: zoom into Backend / layout: row / items: API, Jobs', 'Two parts.'], ['via: back', 'All.']);
    expect(ids(loose, 1)).toEqual(['api', 'backend', 'jobs']);
    expect((shown(loose, 1).api as ElementState).y).toBeGreaterThan((shown(loose, 1).backend as ElementState).y);
    expect(loose.keys[2]?.snapshotId).toBe(loose.keys[0]?.snapshotId);
  });

  it('works inside a zoomed view, with one back for each', () => {
    const one = story(ROOMS, [`via: zoom into Triage / ${DETAILS}`, 'Vitals.', 'Bay.'], ['via: zoom into Check vitals', 'Pulse.'], ['via: back', 'Triage again.'], SCENE, ['via: back', 'All rooms.']);
    expect(ids(one, 2)).toEqual(['check-vitals']);
    expect(one.keys.map(({ snapshotId }) => snapshotId)).toEqual([one.keys[0], one.keys[1], one.keys[2], one.keys[1], one.keys[0]].map((key) => key?.snapshotId));
  });
});

describe('move on', () => {
  it('leaves the old picture behind, and keeps what it lists', () => {
    const fresh = story(ROOMS, ['via: move on / title: Routes / items: North, South', 'North.', 'South.']);
    expect(ids(fresh, 1)).toEqual(['north', 'routes', 'south']);
    expect(stillOf(fresh, 1).camera?.width).toBe(1920);
    const goal = story(['layout: center / items: Plant trees / size: hero', 'Our goal.'], ['via: move on / title: Plant trees / items: Schools, Donors', 'Schools.', 'Donors.']);
    expect(goal.steps[1]).toMatchObject({ verb: 'travel', to: 'right', carry: ['plant-trees'], interim: true });
    expect(ids(goal, 1)).toEqual(['donors', 'plant-trees', 'schools']);
  });

  it('speaks the line for the move over the new title, not over empty space', () => {
    const one = story(ROOMS, ['via: move on / title: Routes / items: North, South', 'Now the routes.', 'North.', 'South.']);
    expect(one.steps.slice(-2)).toMatchObject([{ verb: 'travel' }, { verb: 'place', opening: 'Now the routes.', lines: ['North.', 'South.'] }]);
    expect(one.steps.at(-2)).not.toHaveProperty('line');
  });

  it('needs something to show', () => {
    expect(issuesOf(ROOMS, ['via: move on', 'Next.'])).toContain('1.2: via: move on goes to empty space; list what is there');
  });
});

describe('back', () => {
  const ZOOM: Picture = [`via: zoom into Triage / ${DETAILS}`, 'Vitals.', 'Bay.'];
  const overview = (of: Story): string | undefined => of.keys[0]?.snapshotId;

  it('shows the same picture again, also when the spec lists it', () => {
    const plain = story(ROOMS, ZOOM, ['via: back', 'All.']);
    const listed = story(ROOMS, ZOOM, ['via: back / items: Arrival, Triage, Beds', 'All.']);
    for (const each of [plain, listed]) {
      expect(each.steps.at(-1)).toMatchObject({ verb: 'back', line: 'All.' });
      expect(each.keys[2]?.snapshotId).toBe(overview(each));
    }
    expect(issuesOf(ROOMS, ZOOM, ['via: back', 'One.', 'Two.'])).toEqual(['1.3 (back): nothing is new here, so it takes 1 say line, not 2; a plain back may also have none']);
  });

  it('may show the earlier picture without a word', () => {
    const plain = story(ROOMS, ZOOM, ['via: back'], ['via: zoom into Beds / layout: column / items: Free, Taken', 'Beds.', 'Free.', 'Taken.']);
    const listed = story(ROOMS, ZOOM, ['via: back / items: Arrival, Triage, Beds']);
    for (const each of [plain, listed]) expect(each.keys[2]?.snapshotId).toBe(overview(each));
    expect(plain.steps.filter(({ verb }) => verb === 'back')).toEqual([{ verb: 'back', seconds: 1, rest: 0.4, why: 'via back' }]);
    expect(listed.steps.filter(({ verb }) => verb === 'back')).toEqual([{ verb: 'back', why: 'via back' }]);
    expect(issuesOf(ROOMS, ZOOM, ['via: back / items: Arrival, Triage'])).toEqual([expect.stringContaining('nothing is new here, so it takes 1 say line, not 0')]);
  });

  it('brings one more item into the earlier picture, and leaves that one as it was', () => {
    const before = story(ROOMS);
    const one = story(ROOMS, ZOOM, ['via: back / items: Arrival, Triage, Beds, Pharmacy', 'And a pharmacy.']);
    expect(one.steps.slice(-2)).toMatchObject([{ verb: 'back', copy: true, interim: true }, { verb: 'place', lines: ['And a pharmacy.'] }]);
    expect(ids(one, 2)).toEqual(['arrival', 'beds', 'pharmacy', 'triage']);
    expect(shown(one, 0)).toEqual(shown(before, 0));
  });

  it('changes only the widths, with one line', () => {
    const one = story(ROOMS, ZOOM, ['via: back / items: Arrival, Triage, Beds / widths: 25%, 50%, 25% / size: hero', 'Triage counts.']);
    const boxes = shown(one, 2);
    expect((boxes.triage as ElementState).width).toBeGreaterThan(1.2 * (boxes.beds as ElementState).width);
  });

  it('takes two after a move on out of a zoomed view', () => {
    const one = story(ROOMS, ZOOM, ['via: move on / title: Costs / items: Staff, Rent', 'Staff.', 'Rent.'], ['via: back', 'Triage.'], ['via: back', 'All.']);
    expect(one.keys.slice(3).map(({ snapshotId }) => snapshotId)).toEqual([one.keys[1]?.snapshotId, overview(one)]);
  });

  it('gives a box the shape it had in the earlier picture', () => {
    const row: Picture = ['look: box / items: A long name for one, Two', 'One.', 'Two.'];
    const one = story(row, ['via: zoom into Two / layout: grid / items: A long name for one, C, D, E / look: box', 'C.', 'D.', 'E.'], ['via: back / look: box / items: A long name for one, Two / others: keep / title: Again', 'Again.']);
    const shape = ({ width, height }: ElementState): number => width / height;
    expect(shape(shown(one, 2)['a-long-name-for-one'] as ElementState)).toBeCloseTo(shape(shown(one, 0)['a-long-name-for-one'] as ElementState), 2);
  });

  it('keeps the overview as the zoomed picture changes', () => {
    const plain = story(ROOMS, ['via: zoom into Triage', 'It sorts.'], ['via: back', 'All.']);
    const revised = story(ROOMS, ['via: zoom into Triage / layout: ring / main: Triage / items: A (star), B (star), C (star)', 'A.', 'B.', 'C.'], ['via: back', 'All.']);
    expect(shown(revised, 0)).toEqual(shown(plain, 0));
    expect(shown(revised, 2)).toEqual(shown(plain, 2));
  });
});

describe('a pinned logo', () => {
  const LOGO: Picture = ['layout: grid / items: Acme / at: Acme bottom-right', 'Acme.'];
  const WITH_LOGO: Picture = ['title: Rooms / items: Triage (heart), Beds (bed) / others: keep', 'Triage.', 'Beds.'];

  it('stays in its corner through a new picture, a zoom, a move on and back', () => {
    const one = story(
      LOGO,
      WITH_LOGO,
      ['items: X-ray (star), Lab (star) / others: keep', 'X-ray.', 'Lab.'],
      ['via: zoom into Lab / items: Blood, Cells / others: keep', 'Blood.', 'Cells.'],
      ['via: move on / title: Costs / items: Staff, Rent / others: keep', 'Staff.', 'Rent.'],
      ['via: back', 'The lab.'],
      ['via: back', 'All.'],
    );
    expect(ids(one, 2)).toEqual(['acme', 'lab', 'x-ray']);
    expect(ids(one, 3)).toEqual(['acme', 'blood', 'cells', 'lab']);
    expect(ids(one, 4)).toEqual(['acme', 'costs', 'rent', 'staff']);
    const corner = shown(one, 0).acme as ElementState;
    for (const index of [1, 2, 3, 4, 5, 6]) {
      const box = shown(one, index).acme as ElementState;
      for (const side of ['x', 'y', 'width', 'height'] as const) expect(box[side]).toBeCloseTo(corner[side], 4);
    }
  });

  it('does not cover the element a zoom moves into', () => {
    const one = story(LOGO, WITH_LOGO, ['via: zoom into Beds / items: Ward, Floor / others: keep', 'The beds.', 'Ward.', 'Floor.']);
    const { snapshots, elements } = one.project.story;
    const landing = snapshots[snapshots.findIndex(({ id }) => id === one.keys[1]?.snapshotId) + 1] as Snapshot;
    const world = resolveWorldStates(elements, landing.states);
    const [beds, acme] = [onFrame(world.beds as ElementState, landing.camera ?? FRAME), onFrame(world.acme as ElementState, landing.camera ?? FRAME)];
    const isApart = beds.x + beds.width <= acme.x || acme.x + acme.width <= beds.x || beds.y + beds.height <= acme.y || acme.y + acme.height <= beds.y;
    expect(isApart).toBe(true);
    expect(beds.x).toBeGreaterThanOrEqual(0);
    expect(beds.y).toBeGreaterThanOrEqual(0);
  });

  it('comes along with every camera move by itself, until a picture drops it', () => {
    const one = story(
      LOGO,
      WITH_LOGO,
      ['via: zoom into Beds / items: Ward, Floor', 'Ward.', 'Floor.'],
      ['via: move on / title: Costs / items: Staff, Rent', 'Staff.', 'Rent.'],
      ['via: back / items: Ward, Garden', 'Garden.'],
      ['via: zoom into Ward / items: Doctor, Nurse / others: leave', 'Doctor.', 'Nurse.'],
    );
    expect([1, 2, 3, 4, 5].map((index) => ids(one, index).includes('acme'))).toEqual([true, true, true, true, false]);
  });

  it('is not what stands in the very centre', () => {
    const one = story(['layout: grid / items: Goal / at: Goal center', 'The goal.'], ['via: move on / items: Plan, Build', 'Plan.', 'Build.']);
    expect(ids(one, 1)).toEqual(['build', 'plan']);
  });

  it('does not cover an element that a second zoom moves into', () => {
    for (const corner of ['bottom-left', 'bottom-right', 'left', 'top-left']) {
      const logo: Picture = [`layout: grid / items: Acme (star) / at: Acme ${corner} / size: large`, 'Acme.'];
      // `story` checks that nothing overlaps.
      const one = story(logo, ['items: Sales (star), Support (heart), Growth (bed) / others: keep', 'Sales.', 'Support.', 'Growth.'], ['via: zoom into Sales', 'Sales.'], ['via: zoom into Sales / size: normal', 'Closer.']);
      expect(ids(one, 3)).toEqual(['acme', 'sales']);
    }
  });

  it('is pinned until it is listed elsewhere', () => {
    const refused = issuesOf(LOGO, ['items: Acme, Beds', 'Beds.'], ['via: zoom into Beds / others: keep', 'Ward.']);
    expect(refused).toEqual(['1.3 (center): others: keep does not work with a camera move; list what should come along']);
  });

  it('keeps everything without one, as before', () => {
    const one = story(['layout: column / items: Week one', 'Week one.'], ['layout: grid / items: Note / at: Note bottom-left / others: keep', 'A note.']);
    expect(ids(one, 1)).toEqual(['note', 'week-one']);
  });
});

describe('what the checker says about via', () => {
  it.each<[string, Array<Picture>, string]>([
    ['not on screen', [ROOMS, ['via: zoom into Sales', 'Sales.']], '1.2: via: "Sales" is not on screen; zoom into one of: Arrival, Triage, Beds'],
    ['nothing to go back to', [ROOMS, ['via: back', 'All.']], '1.2: via: back needs an earlier "zoom into" or "move on"'],
    ['first key snapshot', [['via: move on / items: A, B', 'A.', 'B.']], '1.1: via: the story starts here; leave "via" out'],
    ['keep with a zoom', [ROOMS, [`via: zoom into Triage / ${DETAILS} / others: keep`, 'Vitals.', 'Bay.']], '1.2 (column): others: keep does not work with a camera move; list what should come along'],
    ['back with only a title', [ROOMS, ['via: zoom into Beds', 'Beds.'], ['via: back / title: Summary', 'All.']], '1.3 (back): "title" does nothing in a back without items, which shows 1.1 as it was; list the whole picture with the change, or leave it out'],
  ])('%s', (_name, pictures, issue) => {
    expect(issuesOf(...pictures)).toEqual([issue]);
  });

  it('never offers another element for one that left, and its advice works (kl3-04)', () => {
    const one = (label: string): Picture => [`layout: center / items: ${label} (star)`, `Now ${label}.`];
    const closer: Picture = ['via: zoom into Genetics / layout: sidebar / main: Genetics (star) / items: Genes, Mutations / look: text', 'Closer.', 'Genes.', 'Mutations.'];
    const [first, ...more] = issuesOf(one('Cells'), one('Genetics'), one('Evolution'), closer);
    expect(more).toEqual([]);
    expect(first).toBe('1.4: via: "Genetics" is not on screen; it left after 1.2. Do not zoom into anything else: list "Genetics" in the key snapshot before this one too (several things in a row, with reveal together and one say line), or leave "via" out');
    const row: Picture = ['layout: row / items: Cells (star), Genetics (star), Evolution (star) / reveal: together', 'All three.'];
    expect(issuesOf(one('Cells'), one('Genetics'), row, closer)).toEqual([]);
    expect(issuesOf(one('Cells'), one('Genetics'), one('Evolution'), [closer[0].replace('via: zoom into Genetics / ', ''), ...closer.slice(1)] as Picture)).toEqual([]);
  });

  it('asks to go back first when the element waits in the view the camera left', () => {
    const inside = issuesOf(ROOMS, ['via: zoom into Triage', 'Triage.'], ['via: zoom into Beds', 'Beds.']);
    expect(inside).toEqual(['1.3: via: "Beds" is not on screen; it was in 1.1; go back first: put a key snapshot with "via: back" before this one, or leave "via" out']);
    expect(issuesOf(ROOMS, ['via: zoom into Triage', 'Triage.'], ['via: back'], ['via: zoom into Beds', 'Beds.'])).toEqual([]);
  });

  it('says what does not fit in the words of the spec', () => {
    const items = Array.from({ length: 14 }, (_, index) => `A rather long name ${index}`);
    const [issue, ...more] = issuesOf(ROOMS, [`via: zoom into Triage / layout: row / items: ${items.join(', ')}`, ...items]);
    expect(issue).toMatch(/^1\.2 \(row\): 14 items do not fit in a row/);
    expect(more).toEqual([]);
  });
});

describe('silence', () => {
  it('is at most 2.5 s from the start of the camera move to the first word', () => {
    const one = story(ROOMS, [`via: zoom into Triage / ${DETAILS}`, 'Vitals.', 'Bay.'], ['via: back / items: Arrival, Triage, Beds, Pharmacy', 'And a pharmacy.'], ['via: move on / title: Costs / items: Staff, Rent', 'Costs.', 'Staff.', 'Rent.'], ['via: back', 'All.']);
    const first = one.project.story.snapshots.filter(({ kind }) => kind === 'interim').filter(({ id }) => {
      const index = one.project.story.snapshots.findIndex((still) => still.id === id);
      return one.keys.some(({ snapshotId }) => snapshotId === one.project.story.snapshots[index - 1]?.id);
    });
    expect(first).toHaveLength(3);
    for (const { id } of first) expect(silenceFrom(one.project, id)).toBeLessThanOrEqual(2.5 + 1e-9);
  });
});

describe('a silent back', () => {
  const ZOOM: Picture = ['via: zoom into Triage', 'Triage.'];
  /** Seconds from the last word before the camera goes back to the first one after it. */
  const quiet = (...next: Picture[]): number => {
    const { project } = story(ROOMS, ZOOM, ['via: back'], ...next);
    const { segments } = resolveTimeline(project);
    const isSpoken = (id: string): boolean => Boolean(project.speech.segments.find((each) => each.id === id)?.text);
    const from = segments.findIndex((segment) => segment.kind === 'hold' && segment.snapshotId === story(ROOMS, ZOOM).keys[1]?.snapshotId);
    const until = segments.findIndex((segment, index) => index > from && segment.kind === 'hold' && isSpoken(segment.speechSegmentId));
    return segments.slice(from + 1, until < 0 ? undefined : until).reduce((sum, { durationSeconds }) => sum + durationSeconds, 0);
  };

  it.each<[string, number, Picture[]]>([
    ['a zoom into one element', 2.5, [['via: zoom into Triage', 'Triage.']]],
    ['a zoom with a line of its own', 2.5, [['via: zoom into Triage / layout: column / items: Vitals, Bay', 'Inside.', 'Vitals.', 'Bay.']]],
    ['a zoom whose first item speaks first', 3, [['via: zoom into Triage / layout: column / items: Vitals, Bay', 'Vitals.', 'Bay.']]],
    ['a move on', 3, [['via: move on / items: Staff, Rent', 'Staff.', 'Rent.']]],
    ['the end', 2.9, []],
  ])('is short before %s', (_name, most, next) => {
    expect(quiet(...next)).toBeLessThanOrEqual(most + 0.001);
  });
});

describe('a silent picture of what is on screen', () => {
  const ALL = 'layout: row / items: Cost, Time, Risk';
  const said = (...pictures: Picture[]) => story([ALL, 'Cost.', 'Time.', 'Risk.'], ['items: Cost / others: dim', 'Cost it is.'], ...pictures);

  it('is one step without a line, and the next word comes within 2 s, also with a caption (kl4-10)', () => {
    for (const next of ['items: Time', 'items: Time — Saved / bigger: Time']) {
      const one = said([ALL], [`${next} / others: dim`, 'Now time.']);
      expect(one.keys).toHaveLength(4);
      expect(one.steps.at(-2)).toMatchObject({ verb: 'place', lines: [], seconds: 0.6, rest: 0.45 });
      const { segments } = resolveTimeline(one.project);
      const textOf = (id: string): string => one.project.speech.segments.find((each) => each.id === id)?.text ?? '';
      const spoken = segments.filter((segment) => segment.kind === 'hold' && textOf(segment.speechSegmentId) !== '');
      const [before, after] = spoken.slice(-2);
      expect(after!.startSeconds - (before!.startSeconds + before!.durationSeconds)).toBeLessThan(2);
    }
  });

  it('that moves something takes its time, and what follows comes in one move', () => {
    const one = story([ALL, 'Cost.', 'Time.', 'Risk.'], ['layout: column / title: Cost / items: Time, Risk'], ['layout: column / title: Cost / items: Time, Risk, Scope', 'And scope.']);
    expect(one.steps.slice(-2)).toEqual([expect.objectContaining({ seconds: 0.8, rest: 0.3 }), expect.objectContaining({ pace: 'quick' })]);
    expect(silencesOver(one.project)).toEqual([]);
  });

  it('rests for a moment at the end', () => {
    const one = said([ALL]);
    expect(one.steps.at(-1)).not.toHaveProperty('rest');
    expect(one.project.speech.segments.at(-1)).toMatchObject({ text: '', durationSeconds: 1.5 });
  });

  it('is refused where something is new, or stands out', () => {
    const issues = (last: Picture): string[] => issuesOf([ALL, 'Cost.', 'Time.', 'Risk.'], last);
    expect(issues([`${ALL}, Scope`])).toEqual(['1.2 (row): 0 say lines for 1 new item; write a short spoken sentence about "Scope". "Cost", "Time", "Risk" are already on screen and get no line']);
    expect(issues(['items: Cost / others: dim'])).toEqual(['1.2 (row): nothing is new here, so it takes 1 say line, not 0']);
  });
});

describe('a move on to an empty place', () => {
  it('speaks the extra line over the first item when nothing else enters with it', () => {
    const one = story(ROOMS, ['via: move on / items: Costs (coins), Staff (users)', 'Now the money.', 'Costs.', 'Staff.']);
    expect(one.steps.slice(-2)).toMatchObject([{ verb: 'travel' }, { verb: 'place', lines: ['Now the money. Costs.', 'Staff.'] }]);
    expect(one.steps.at(-2)).not.toHaveProperty('line');
  });
});

describe('a picture after another in the same view', () => {
  const old: Picture = ['title: Today / items: Late trucks, Full depots / reveal: together', 'Today.'];
  const silences = (of: Story): number[] => of.keys.slice(1).map((_key, index) => {
    const { segments } = resolveTimeline(of.project);
    const ends = segments.filter((segment) => segment.kind === 'hold' && segment.snapshotId === of.keys[index]?.snapshotId).at(-1)!;
    const from = ends.startSeconds + ends.durationSeconds;
    const next = segments.find((segment) => segment.kind === 'hold' && segment.startSeconds >= from && segment.durationSeconds > 0)!;
    return next.startSeconds - from;
  });

  it('comes in while the old one fades out when nothing stays: never both to read, hardly ever nothing', () => {
    for (const next of ['layout: center / items: One plan / look: text', 'title: Now / items: Plan, Build / reveal: together', 'layout: ring / main: Hub (star) / items: A one, B two, C three / reveal: together']) {
      const one = story(old, [next, 'Now.']);
      expect(one.steps.at(-1)).toMatchObject({ pace: 'steady' });
      const move = resolveTimeline(one.project).segments.filter((segment) => segment.kind === 'transition').at(-1)!;
      const before = new Set(Object.keys(stillOf(one, 0).states));
      let empty = 0;
      for (let step = 1; step < 100; step += 1) {
        const { elements } = stateAt(one.project, move.startSeconds + (move.durationSeconds * step) / 100);
        const [gone, come] = [true, false].map((isOld) => Math.max(0, ...elements.filter(({ elementId }) => before.has(elementId) === isOld).map(({ opacity }) => opacity)));
        expect(Math.min(gone!, come!)).toBeLessThan(0.1);
        if (Math.max(gone!, come!) < 0.1) empty += move.durationSeconds / 100;
      }
      expect(empty).toBeLessThan(0.3);
      expect(silences(one)[0]).toBeLessThanOrEqual(2.5);
    }
  });

  it('speaks within 2.5 s when boxes take other places and new ones come', () => {
    const one = story(
      ['layout: column / items: Before [Sheets, Mail, Reports] / look: container / reveal: together', 'Before.'],
      ['layout: columns / columns: Before [Sheets, Mail, Reports] | After [Workspace, Updates] / look: container / reveal: together', 'After.'],
      ['layout: row / items: After [Workspace, Updates], Before [Sheets, Mail, Reports], Next [Plans] / look: container / reveal: together', 'Next.'],
    );
    for (const seconds of silences(one)) expect(seconds).toBeLessThanOrEqual(2.501);
  });
});
