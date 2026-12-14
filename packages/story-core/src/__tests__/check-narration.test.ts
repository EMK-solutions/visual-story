import { describe, expect, it } from 'vitest';
import type { NarrationSnapshot } from '../narration-draft';
import { segmentIdsOf } from '../speech';
import { parseStoryboardSpec } from '../storyboard-spec';
import { checkNarrationDraft } from '../verbs/check-narration';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { storyLines } from '../voice/lines';

const SENTENCES = ['We open a hospital.', 'It has an arrival hall.', 'It has beds.', 'Now look at one thing.', 'There is more to see.', 'That is all.'];
const script = (count: number): string[] => SENTENCES.slice(0, count);

const item = (label: string, icon: string | null = null) => ({ label, icon });
const picture = (fields: Partial<NarrationSnapshot>, ...say: number[][]): NarrationSnapshot => ({ name: 'picture', layout: 'center', title: [], items: [], ...fields, say });
const replyOf = (...snapshots: NarrationSnapshot[]): string => JSON.stringify({ title: 'Hospital', lengthSeconds: 99, scenes: [{ title: 'S', snapshots: snapshots.map((each, index) => ({ ...each, name: `k${index + 1}` })) }] });

const ARRIVAL = item('Arrival', 'star');
const BEDS = item('Beds', 'bed');
const ROOMS = picture({ layout: 'row', items: [ARRIVAL, BEDS] }, [1], [2]);

/** The segments of each beat with words of the story compiled from the spec text. */
function beatsIn(text: string | null): string[][] {
  const parsed = parseStoryboardSpec(text ?? '');
  const compiled = compileStoryboardSpec(parsed.spec);
  if (!parsed.ok || !compiled.ok) throw new Error([...(parsed.ok ? [] : parsed.issues), ...compiled.issues].join('\n'));
  const { story, speech } = compiled.project;
  const textOf = new Map(speech.segments.map(({ id, text: words }) => [id, words]));
  expect(storyLines(compiled.project).map((line) => line.text).filter((line) => line !== '')).toEqual(speech.segments.map((segment) => segment.text).filter((line) => line !== ''));
  return story.sceneIds.flatMap((id) => story.scenes[id]!.beats).map((beat) => segmentIdsOf(beat).map((id) => textOf.get(id) ?? '')).filter(([first]) => first !== '');
}

describe('two lists where the picture has one beat', () => {
  it.each<[string, NarrationSnapshot, string[][]]>([
    ['a highlight', picture({ layout: 'row', items: [item('Beds')], others: 'dim' }, [3], [4]), [script(4).slice(2)]],
    ['a picture with one new item', picture({ items: [item('Ward', 'heart')] }, [3], [4]), [script(4).slice(2)]],
    ['a zoom that shows its element alone', picture({ via: 'zoom-into', zoomInto: 'Beds', items: [BEDS] }, [3], [4]), [script(4).slice(2)]],
    ['a move on that carries nothing', picture({ via: 'move-on', items: [item('Ward', 'heart')] }, [3], [4]), [script(4).slice(2)]],
    ['a move on that carries nothing, with a title', picture({ via: 'move-on', title: [item('Costs')], items: [item('Ward', 'heart')] }, [3], [4]), [[SENTENCES[2]!], [SENTENCES[3]!]]],
  ])('keep every segment of its own: %s', (_name, last, beats) => {
    const result = checkNarrationDraft(replyOf(ROOMS, last), script(4));
    expect(result.issues).toEqual([]);
    expect(result.ok).toBe(true);
    expect(beatsIn(result.text)).toEqual([[SENTENCES[0]], [SENTENCES[1]], ...beats]);
  });

  it('keep them apart in a revision too, where code joins the lines of a camera move', () => {
    const zoom = picture({ via: 'zoom-into', zoomInto: 'Beds', items: [BEDS] }, [3], [4, 5]);
    const result = checkNarrationDraft(replyOf(ROOMS, zoom), script(5), { kind: 'revision' });
    expect(result.issues).toEqual([]);
    expect(beatsIn(result.text).at(-1)).toEqual(script(5).slice(2));
    expect(result.hints).toEqual([]);
  });
});

describe('a picture without a list', () => {
  it('is told, and no label is spoken', () => {
    const result = checkNarrationDraft(replyOf(ROOMS, picture({ items: [item('Ward', 'heart')] })), script(2));
    expect(result.ok).toBe(false);
    expect(result.issues).toEqual(['1.2 (center): 0 say lines for 1 new item; write a short spoken sentence about "Ward"']);
    expect(result.text).not.toContain('say: Ward');
  });

  it('is told in a highlight, which gets a line from code in a draft from a brief', () => {
    const result = checkNarrationDraft(replyOf(ROOMS, picture({ items: [item('Beds')], others: 'dim' })), script(2));
    expect(result.issues).toEqual([expect.stringContaining('1 say line')]);
    expect(result.text).not.toContain('say: Beds');
  });
});

describe('checkNarrationDraft', () => {
  const WIDE = picture({ layout: 'columns', items: [], columns: [[ARRIVAL], [BEDS]], widths: [50, 50, 50] }, [1], [2]);

  it('tells wrong numbers and a wrong layout in one answer, without a text', () => {
    const result = checkNarrationDraft(replyOf({ ...WIDE, say: [[1], [14]] }), script(2));
    expect(result.issues).toEqual([
      '1.1: there is no segment 14; the script has segments 1 to 2',
      'segment 2 is in no key snapshot; put it in say where it is spoken, after 1',
      expect.stringContaining('widths has 3 values'),
    ]);
    expect(result).toMatchObject({ ok: false, text: null });
  });

  it('gives the text with the script when only the layout is wrong', () => {
    const result = checkNarrationDraft(replyOf(WIDE), script(2));
    expect(result.issues).toEqual([expect.stringContaining('widths has 3 values')]);
    for (const sentence of script(2)) expect(result.text).toContain(sentence);
  });

  it('names an unknown icon', () => {
    const result = checkNarrationDraft(replyOf(ROOMS), script(2), { isKnownIcon: (icon) => icon !== 'lucide:bed' });
    expect(result.issues).toEqual(['1.1: icon "bed" of "Beds" does not exist']);
  });

  it('reads a reply in a fence, and refuses one that is no JSON or has another shape', () => {
    expect(checkNarrationDraft(`\`\`\`json\n${replyOf(ROOMS)}\n\`\`\``, script(2)).ok).toBe(true);
    expect(checkNarrationDraft('Here it is.', script(2))).toEqual({ ok: false, text: null, issues: ['The reply is not valid JSON. Return one JSON object and nothing else.'], hints: [] });
    expect(checkNarrationDraft('{"title":"T"}', script(2))).toMatchObject({ ok: false, text: null, issues: [expect.stringMatching(/^scenes: /)] });
  });

  it.each([
    [9, undefined],
    [45, 45],
    [601, undefined],
    [undefined, undefined],
  ])('takes a length of %s s as %s, never that of the answer', (lengthSeconds, expected) => {
    const result = checkNarrationDraft(replyOf(ROOMS), script(2), lengthSeconds === undefined ? {} : { lengthSeconds });
    expect(result.ok).toBe(true);
    expect(result.spec?.lengthSeconds).toBe(expected);
  });

  it('refuses a draft whose words are not those of the script, without naming them', () => {
    const result = checkNarrationDraft(replyOf(ROOMS), ['One.', 'Two\nin two lines.']);
    expect(result).toEqual({ ok: false, text: null, issues: ['The words of the draft are not those of the script (segment 2). This is a fault of the program, not of the answer.'], hints: [] });
  });

  it('tells no hint about a sentence that the author repeats, and one about an odd icon', () => {
    const items = [ARRIVAL, BEDS, item('Ward')];
    const result = checkNarrationDraft(replyOf(picture({ layout: 'row', items }, [1], [2], [3])), ['And then we wait again.', 'And then we wait again.', 'And then we wait again.']);
    expect(result.ok).toBe(true);
    expect(result.hints).toEqual(['1.1: only "Ward" has no icon; give every item one, or none']);
  });
});
