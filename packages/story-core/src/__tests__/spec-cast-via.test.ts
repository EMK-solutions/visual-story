import { describe, expect, it } from 'vitest';
import { parseStoryboardSpec } from '../storyboard-spec';
import { castSpec, type Cast, type CastPicture } from '../verbs/spec-cast';

/** Each string is one key snapshot: its fields, after " / ". */
function cast(...snapshots: string[]): Cast {
  const body = snapshots.map((fields) => `### Key snapshot\n${fields.split(' / ').map((line) => `- ${line}`).join('\n')}\n- say: Hi`).join('\n');
  const parsed = parseStoryboardSpec(`# T\n## S\n${body}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return castSpec(parsed.spec);
}

const picture = (result: Cast, index: number): CastPicture => result.pictures.flat()[index] as CastPicture;
const ids = (mentions: ReadonlyArray<{ id: string }>): string[] => mentions.map(({ id }) => id);
const ROOMS = 'items: Triage (heart), Beds (bed), Lab (star)';

describe('castSpec: via', () => {
  it('names the element moved into and what comes along', () => {
    const result = cast(`title: Rooms / ${ROOMS}`, 'via: zoom into triage / title: Rooms / items: Triage, Vitals');
    expect(picture(result, 1)).toMatchObject({ camera: { move: 'zoom', into: 'triage', carry: ['rooms'] }, from: 0 });
    expect(picture(result, 1).items).toMatchObject([{ id: 'triage', isNew: false }, { id: 'vitals', isNew: true }]);
  });

  it('shows the element moved into with its icon when it becomes the title, and as its text when asked', () => {
    expect(picture(cast(ROOMS, 'via: zoom into Triage / items: Vitals'), 1).title).toMatchObject([{ id: 'triage', isNew: false, shows: 'whole' }]);
    expect(picture(cast(ROOMS, 'via: zoom into Triage / items: Vitals / look: text'), 1).title).toMatchObject([{ id: 'triage', isNew: false, form: 'title' }]);
  });

  it('keeps a big icon that the title writes again over a list of words (kl3-01)', () => {
    const titleOf = (rooms: string, title: string) => picture(cast(rooms, `via: zoom into Triage / layout: column / title: ${title} / items: Vitals, Bay / look: text`), 1).title;
    expect(titleOf(`${ROOMS} / look: icon-top`, 'Triage (heart)')).toMatchObject([{ id: 'triage', shows: 'whole' }]);
    expect(titleOf(`${ROOMS} / look: icon-top`, 'Triage')).toMatchObject([{ id: 'triage', form: 'title' }]);
    expect(titleOf(`${ROOMS} / look: icon-label`, 'Triage (heart)')).toMatchObject([{ id: 'triage', form: 'title' }]);
  });

  it('makes an element the zoom left a new one in the zoomed view, and back shows the old one', () => {
    const result = cast(ROOMS, 'via: zoom into Triage / items: Vitals, Bay', 'title: Triage / items: Vitals, Bay, Beds', `via: back / ${ROOMS}, Pharmacy`);
    expect(result.issues).toEqual([]);
    expect(picture(result, 2).units).toEqual([ids(picture(result, 2).items)[2]]);
    expect(ids(picture(result, 3).items).slice(0, 3)).toEqual(['triage', 'beds', 'lab']);
    expect(picture(result, 2).items[2]?.id).not.toBe('beds');
  });

  it('compares with the picture it comes back to', () => {
    const result = cast(ROOMS, 'via: zoom into Triage', 'via: zoom into Triage / items: Vitals, Bay', 'via: back', 'via: back / items: Triage, Beds, Lab, Pharmacy');
    expect(result.pictures.flat().map(({ from }) => from)).toEqual([-1, 0, 1, 1, 0]);
    expect(picture(result, 4).units).toEqual(['pharmacy']);
    expect(picture(result, 3).camera).toEqual({ move: 'back', carry: [], isPlain: true });
  });

  it('compares the picture after a back without content with the one it shows', () => {
    const result = cast(ROOMS, 'via: zoom into Triage', 'via: back', `${ROOMS}, Pharmacy`);
    expect(picture(result, 3)).toMatchObject({ from: 0, units: ['pharmacy'] });
  });

  it('does not let the zoomed view decide the shape of the card', () => {
    const shape = (...more: string[]) => cast('look: box / items: Triage, Beds, Lab', ...more).elements.find(({ id }) => id === 'triage')?.content;
    expect(shape('via: zoom into Triage')).toEqual(shape());
  });
});
