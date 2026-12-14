import { describe, expect, it } from 'vitest';
import { narrationDraftJsonSchema, narrationDraftSchema, narrationRevisionJsonSchema, segmentNumberIssues, toNarrationDraft, type NarrationDraft, type NarrationSnapshot } from '../narration-draft';
import { draftShapeIssues, specDraftJsonSchema } from '../spec-draft';
import { parseStoryboardSpec } from '../storyboard-spec';
import { spokenSegments } from '../verbs/segment-marks';

interface JsonSchema {
  type?: string;
  anyOf?: JsonSchema[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  minItems?: number;
  maxItems?: number;
  minimum?: number;
  maximum?: number;
  maxLength?: number;
}

const snapshot = (...say: number[][]): NarrationSnapshot => ({ name: 'one', layout: 'center', title: [], items: [{ label: 'One' }], say });
/** Each list is a scene: the `say` of its key snapshots. */
const draftOf = (...scenes: number[][][][]): NarrationDraft => ({ title: 'T', scenes: scenes.map((says) => ({ title: 'S', snapshots: says.map((say) => snapshot(...say)) })) });
const read = (say: unknown, sceneCount = 1) => {
  const { say: _say, ...rest } = snapshot();
  const scene = { title: 'S', snapshots: [{ ...rest, ...(say === undefined ? {} : { say }) }] };
  return narrationDraftSchema.safeParse({ title: 'T', scenes: Array.from({ length: sceneCount }, () => scene) });
};
const issuesOf = (result: ReturnType<typeof read>): string[] => (result.success ? [] : draftShapeIssues(result.error));

const scenesOf = (schema: Record<string, unknown>): JsonSchema => (schema as JsonSchema).properties!.scenes!;
const sayOf = (schema: Record<string, unknown>): JsonSchema => scenesOf(schema).items!.properties!.snapshots!.items!.properties!.say!;

/** Every object in a schema, at any depth. */
function objectsIn(schema: unknown): JsonSchema[] {
  if (typeof schema !== 'object' || schema === null) return [];
  const own = 'properties' in schema && (schema as JsonSchema).type === 'object' ? [schema as JsonSchema] : [];
  return [...own, ...Object.values(schema).flatMap(objectsIn)];
}

describe('the JSON schemas of a draft from a script', () => {
  it.each([
    ['draft', narrationDraftJsonSchema()],
    ['revision', narrationRevisionJsonSchema()],
  ])('ask for lists of segment numbers in a %s', (_name, schema) => {
    const say = sayOf(schema);
    expect(say).toMatchObject({ type: 'array', minItems: 1, maxItems: 18 });
    expect(say.items).toMatchObject({ type: 'array', minItems: 1 });
    expect(say.items).not.toHaveProperty('maxItems');
    expect(say.items!.items).toEqual({ type: 'integer', minimum: 1, maximum: 999 });
    expect(scenesOf(schema)).toMatchObject({ minItems: 1, maxItems: 6 });
    expect(scenesOf(schema).items!.properties!.snapshots).toMatchObject({ minItems: 1, maxItems: 12 });
  });

  it('require every property', () => {
    for (const schema of [narrationDraftJsonSchema(), narrationRevisionJsonSchema()]) {
      const objects = objectsIn(schema);
      expect(objects.length).toBeGreaterThan(5);
      for (const { properties, required } of objects) expect([...required!].sort()).toEqual(Object.keys(properties!).sort());
    }
  });

  it('have notApplied in a revision only', () => {
    expect(narrationDraftJsonSchema().properties).not.toHaveProperty('notApplied');
    expect(narrationRevisionJsonSchema().properties).toHaveProperty('notApplied');
  });

  it('leave the one for a brief as it was: 3 scenes, and say lines of words', () => {
    expect(scenesOf(specDraftJsonSchema()).maxItems).toBe(3);
    expect(sayOf(specDraftJsonSchema())).toMatchObject({ minItems: 1, maxItems: 18, items: { type: 'string', maxLength: 240 } });
  });
});

describe('reading a draft from a script', () => {
  it('takes a reply that leaves fields out, and one without a list', () => {
    expect(read([[1], [2, 3]]).success).toBe(true);
    expect(read([]).success).toBe(true);
  });

  it('names the place of what is no list of numbers', () => {
    expect(issuesOf(read(undefined))).toEqual([expect.stringMatching(/^1\.1 say: /)]);
    expect(issuesOf(read([['The words.']]))).toEqual([expect.stringMatching(/^1\.1 say 1 1: .*number/)]);
    expect(issuesOf(read(['The words.']))).toEqual([expect.stringMatching(/^1\.1 say 1: .*array/)]);
    expect(issuesOf(read([[1], [4.5]]))).toEqual([expect.stringMatching(/^1\.1 say 2 1: .*int/)]);
    expect(issuesOf(read([[1], []]))).toEqual([expect.stringMatching(/^1\.1 say 2: /)]);
    expect(read([[0]]).success).toBe(false);
    expect(read([[1000]]).success).toBe(false);
  });

  it('takes up to 6 scenes', () => {
    expect(read([[1]], 6).success).toBe(true);
    expect(issuesOf(read([[1]], 7))).toEqual([expect.stringMatching(/^scenes: /)]);
  });

  it('asks where a zoom goes, as in a draft from a brief', () => {
    const zoom = { title: 'T', scenes: [{ title: 'S', snapshots: [{ ...snapshot([1]), via: 'zoom-into' }] }] };
    expect(issuesOf(narrationDraftSchema.safeParse(zoom))).toEqual(['1.1 zoomInto: name the element on screen that the camera zooms into']);
  });
});

describe('segmentNumberIssues', () => {
  it('finds nothing in 12 numbers right in 3 scenes', () => {
    expect(segmentNumberIssues(draftOf([[[1, 2]], [[3], [4, 5]]], [[[6]], [[7], [8], [9]]], [[[10, 11, 12]]]), 12)).toEqual([]);
  });

  it.each<[string, NarrationDraft, number, string[]]>([
    ['an unknown number', draftOf([[[1]], [[2]], [[3, 14]]]), 3, ['1.3: there is no segment 14; the script has segments 1 to 3']],
    ['one in two key snapshots', draftOf([[[1]], [[2], [3]], [[3], [4]]]), 4, ['segment 3 is in 1.2 and again in 1.3; keep it once']],
    ['one twice in a key snapshot', draftOf([[[1]], [[2], [2], [3]]]), 3, ['segment 2 is twice in 1.2; keep it once']],
    ['one twice in a list', draftOf([[[1]], [[2, 2], [3]]]), 3, ['segment 2 is twice in 1.2; keep it once']],
    ['a missing one', draftOf([[[1], [2, 3]], [[5]]]), 5, ['segment 4 is in no key snapshot; put it in say where it is spoken, between 3 and 5']],
    ['missing neighbours', draftOf([[[1, 2, 3]], [[7]]]), 7, ['segments 4 to 6 are in no key snapshot; put them in say where they are spoken, between 3 and 7']],
    ['a missing start', draftOf([[[3]], [[4]]]), 4, ['segments 1 to 2 are in no key snapshot; put them in say where they are spoken, before 3']],
    ['a missing end', draftOf([[[1]], [[2]]]), 3, ['segment 3 is in no key snapshot; put it in say where it is spoken, after 2']],
    ['nothing at all', draftOf([[]]), 3, ['segments 1 to 3 are in no key snapshot; put them in say where they are spoken']],
    ['two out of order', draftOf([[[1], [2]], [[3]], [[4], [6], [5]]]), 6, ['1.3: segment 5 comes after segment 6; give the segments in the order of the script']],
  ])('tells %s', (_name, draft, count, issues) => {
    expect(segmentNumberIssues(draft, count)).toEqual(issues);
  });

  it('tells a wrong order once per key snapshot, across scenes too', () => {
    expect(segmentNumberIssues(draftOf([[[2], [1], [4], [3]]], [[[6]]], [[[5]]]), 6)).toEqual([
      '1.1: segment 1 comes after segment 2; give the segments in the order of the script',
      '3.1: segment 5 comes after segment 6; give the segments in the order of the script',
    ]);
  });

  it('tells everything at once: unknown, twice, missing, out of order', () => {
    expect(segmentNumberIssues(draftOf([[[1], [3]], [[2], [9], [3]]]), 4).map((issue) => /no segment|again|no key snapshot|comes after/.exec(issue)?.[0])).toEqual(['no segment', 'again', 'no key snapshot', 'comes after']);
  });
});

describe('toNarrationDraft', () => {
  it('counts the words of a spec through all scenes, continued segments and silent pictures too', () => {
    const parsed = parseStoryboardSpec(`# T
## One
### Key snapshot: a
- items: A, B
- say:
  - First.
  - Second.
  + Third.
### Key snapshot: b
- items: A
- others: leave
- say:
## Two
### Key snapshot: c
- items: C
- say: Fourth.`);
    if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
    const draft = toNarrationDraft(parsed.spec);
    expect(draft.scenes.map(({ snapshots }) => snapshots.map(({ say }) => say))).toEqual([[[[1], [2, 3]], []], [[[4]]]]);
    expect(draft.scenes[0]!.snapshots[0]).toMatchObject({ name: 'a', layout: 'row', via: null });
    expect(spokenSegments(parsed.spec)).toEqual(['First.', 'Second.', 'Third.', 'Fourth.']);
    expect(narrationDraftSchema.safeParse(draft).success).toBe(true);
  });
});
