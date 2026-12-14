import { describe, expect, it } from 'vitest';
import { storylineOutline } from '../outline';
import { speechReader } from '../speech';
import { formatStoryboardSpec, parseStoryboardSpec } from '../storyboard-spec';
import type { Project } from '../types';
import { compileStoryboardSpec, type SpecCompileResult } from '../verbs/from-spec';
import { withJoinedLines, withTidyFeatures } from '../verbs/spec-tidy';

/** A say line continued with `+` is one line: its further segments are said while the picture, or the view the camera arrived at, stays. */

/** One key snapshot: its fields apart by " / ", then its say lines; a line break in one is written as a `+` row. */
type Picture = [fields: string, ...say: string[]];

const textOf = (pictures: readonly Picture[]): string =>
  `# T\n## S\n${pictures.map(([fields, ...say]) => [`### Key snapshot`, ...fields.split(' / ').map((field) => `- ${field}`), '- say:', ...say.map((line) => `  - ${line.replace(/\n/g, '\n  + ')}`)].join('\n')).join('\n')}`;

function specOf(...pictures: Picture[]) {
  const parsed = parseStoryboardSpec(textOf(pictures));
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

const result = (...pictures: Picture[]): SpecCompileResult => compileStoryboardSpec(specOf(...pictures));

function compiled(...pictures: Picture[]): Project {
  const each = result(...pictures);
  if (!each.ok) throw new Error(each.issues.join('\n'));
  return each.project;
}

/** Each beat with words: whether it is a key snapshot, its segments, and what shows on it of `ids`. */
function beatsOf(project: Project, ...ids: string[]) {
  const { story, speech } = project;
  const read = speechReader(speech);
  const stills = new Map(story.snapshots.map((still) => [still.id, still]));
  return story.sceneIds
    .flatMap((id) => story.scenes[id]!.beats)
    .map((beat) => {
      const still = stills.get(beat.snapshotId)!;
      return { isKey: still.kind !== 'interim', said: read(beat).map(({ text }) => text), shows: ids.filter((id) => (still.states[id]?.opacity ?? 0) > 0.5) };
    })
    .filter(({ said }) => said[0] !== '');
}

const ROOMS: Picture = ['items: Arrival (star), Beds (bed)', 'Arrival.', 'Beds.'];
const TITLED: Picture = ['title: Hospital / items: Arrival (star), Beds (bed)', 'Arrival.', 'Beds.'];

describe('a continued say line in a picture', () => {
  it('stays on the beat of its one item', () => {
    expect(beatsOf(compiled(['items: Arrival (star)', 'One.\nTwo.\nThree.']), 'arrival')).toEqual([{ isKey: true, said: ['One.', 'Two.', 'Three.'], shows: ['arrival'] }]);
  });

  it('keeps one line per item: the next item comes with the next "-" line', () => {
    expect(beatsOf(compiled(['items: Arrival (star), Triage (heart), Beds (bed)', 'One.', 'Two.\nStill two.', 'Three.']), 'arrival', 'triage', 'beds')).toEqual([
      { isKey: false, said: ['One.'], shows: ['arrival'] },
      { isKey: false, said: ['Two.', 'Still two.'], shows: ['arrival', 'triage'] },
      { isKey: true, said: ['Three.'], shows: ['arrival', 'triage', 'beds'] },
    ]);
  });

  it('is the one line of reveal: together', () => {
    expect(beatsOf(compiled(['items: Arrival (star), Beds (bed) / reveal: together', 'Both.\nAnd more.']), 'arrival', 'beds')).toEqual([{ isKey: true, said: ['Both.', 'And more.'], shows: ['arrival', 'beds'] }]);
  });

  it('is the one line of a highlight with others: dim', () => {
    const project = compiled([ROOMS[0], 'Arrival.', 'Beds.'], ['items: Beds / others: dim', 'Look here.\nIt is full.']);
    expect(beatsOf(project).at(-1)).toMatchObject({ isKey: true, said: ['Look here.', 'It is full.'] });
  });

  it('gives as many key snapshots as without it', () => {
    const keys = (line: string): number => storylineOutline(compiled(ROOMS, ['items: Arrival, Beds, Exit (door-open)', line])).scenes.flatMap(({ beats }) => beats.filter(({ kind }) => kind !== 'interim')).length;
    expect(keys('Exit.\nAnd out.')).toBe(keys('Exit.'));
  });

  it('refuses a line too many with the message of today', () => {
    const issue = '1.1 (center): 2 say lines for 1 new item; write a short spoken sentence about "Arrival"';
    expect(result(['items: Arrival (star)', 'One.', 'Two.']).issues).toEqual([issue]);
    expect(result(['items: Arrival (star)', 'One.\nMore.', 'Two.']).issues).toEqual([issue]);
  });
});

describe('a continued line for a camera move', () => {
  const MOVE = 'We go there,\nand look around.';
  const SAID = ['We go there,', 'and look around.'];

  it('stays on the camera beat of a zoom, and the new item comes with the line after it', () => {
    const project = compiled(ROOMS, ['via: zoom into Beds / items: Ward (heart)', MOVE, 'The ward.']);
    expect(beatsOf(project, 'ward').slice(2)).toEqual([{ isKey: false, said: SAID, shows: [] }, { isKey: true, said: ['The ward.'], shows: ['ward'] }]);
  });

  it('stays on the camera beat of a move on that takes something along', () => {
    const project = compiled(TITLED, ['via: move on / title: Hospital / items: Ward (heart)', MOVE, 'The ward.']);
    expect(beatsOf(project, 'ward').slice(2)).toEqual([{ isKey: false, said: SAID, shows: [] }, { isKey: true, said: ['The ward.'], shows: ['ward'] }]);
  });

  it('stays on the opening after a move on that takes nothing along, over the new title', () => {
    const project = compiled(ROOMS, ['via: move on / title: Costs / items: Ward (heart)', MOVE, 'The ward.']);
    expect(beatsOf(project, 'costs', 'ward').slice(2)).toEqual([{ isKey: false, said: SAID, shows: ['costs'] }, { isKey: true, said: ['The ward.'], shows: ['costs', 'ward'] }]);
  });

  it('goes on with the line of the first item, each segment apart, after one without a title', () => {
    const project = compiled(ROOMS, ['via: move on / items: Ward (heart)', MOVE, 'The ward.']);
    expect(beatsOf(project, 'ward').slice(2)).toEqual([{ isKey: true, said: [...SAID, 'The ward.'], shows: ['ward'] }]);
    const plain = compiled(ROOMS, ['via: move on / items: Ward (heart)', 'We go there.', 'The ward.']);
    expect(beatsOf(plain).at(-1)?.said).toEqual(['We go there. The ward.']);
  });

  it('stays on the beat of a way back', () => {
    const inside: Picture = ['via: zoom into Beds / items: Ward (heart)', 'The ward.'];
    expect(beatsOf(compiled(ROOMS, inside, ['via: back', 'Back again,\nto all of it.'])).at(-1)).toMatchObject({ isKey: true, said: ['Back again,', 'to all of it.'] });
    const more = compiled(ROOMS, inside, ['via: back / items: Arrival, Beds, Exit (door-open)', MOVE, 'The exit.']);
    expect(beatsOf(more, 'exit').slice(-2)).toEqual([{ isKey: false, said: SAID, shows: [] }, { isKey: true, said: ['The exit.'], shows: ['exit'] }]);
  });

  it('stays whole on a zoom that is the whole picture', () => {
    const project = compiled(ROOMS, ['via: zoom into Beds / layout: center / items: Beds', 'The beds.\nAll are full.']);
    expect(beatsOf(project).at(-1)).toMatchObject({ isKey: true, said: ['The beds.', 'All are full.'] });
  });
});

describe('lines that a tidy joins', () => {
  const sayOf = (tidy: typeof withJoinedLines, ...pictures: Picture[]): string[] => tidy(specOf(...pictures)).scenes[0]!.snapshots.at(-1)!.say;

  it('keep their segments apart when one has a break, and are joined with a space as before without', () => {
    expect(sayOf(withJoinedLines, ['items: Arrival (star)', 'One.\nTwo.', 'Three.'])).toEqual(['One.\nTwo.\nThree.']);
    expect(sayOf(withJoinedLines, ['items: Arrival (star)', 'One.', 'Two.'])).toEqual(['One. Two.']);
    expect(sayOf(withJoinedLines, ROOMS, ['via: zoom into Beds / items: Ward (heart)', 'Go.', 'One.\nTwo.', 'Three.'])).toEqual(['Go.', 'One.\nTwo.\nThree.']);
  });

  it('do so in a highlight too', () => {
    expect(sayOf(withTidyFeatures, ROOMS, ['items: Beds / others: dim', 'One.\nTwo.', 'Three.'])).toEqual(['One.\nTwo.\nThree.']);
    expect(sayOf(withTidyFeatures, ROOMS, ['items: Beds / others: dim', 'One.', 'Two.'])).toEqual(['One. Two.']);
  });

  it('compile the same after the spec was written out and read again', () => {
    const spec = specOf(ROOMS, ['via: zoom into Beds / items: Ward (heart)', 'We go there,\nand look.', 'The ward.\nFull.']);
    const again = parseStoryboardSpec(formatStoryboardSpec(spec));
    expect(again.spec).toEqual(spec);
    expect(compileStoryboardSpec(again.spec)).toEqual(compileStoryboardSpec(spec));
  });
});
