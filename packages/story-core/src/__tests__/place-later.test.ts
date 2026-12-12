import { describe, expect, it } from 'vitest';
import { expandCards, inlineCardContent } from '../verbs/cards';
import { compositeLayout } from '../verbs/children';
import type { PlacePicture, PlaceStep } from '../verbs/place-types';
import { agentScriptJsonSchema, storyScriptSchema, type VerbStep } from '../verbs/script';
import { cards, compile } from './place-helpers';

const ITEMS = cards(['a', 'b', 'c']);

/** The error of a `place` step with these fields, after the script schema has read it. */
function refusal(body: Partial<NonNullable<PlacePicture['body']>>, picture: Partial<PlacePicture> = {}, step: Partial<PlaceStep> = {}): string {
  const written: VerbStep = { verb: 'place', picture: { body: { layout: 'row', items: ['a', 'b'], ...body }, ...picture }, lines: ['One.', 'Two.'], ...step };
  const script = storyScriptSchema.safeParse({ id: 'test', elements: ITEMS, scenes: [{ title: 'Scene', steps: [written] }] });
  expect(script.error?.issues ?? []).toEqual([]);
  try {
    compile(ITEMS, [written]);
  } catch (error) {
    // Behind the place of the step: `scenes.0.steps.0: "place": …`.
    return String(error).replace(/^[^]*steps\.0[^:]*:\s/, '');
  }
  return '';
}

describe('words of the place step that are not built yet', () => {
  it.each([
    ['sequence', 'KL4'],
    ['timeline', 'KL5'],
    ['tree', 'KL5'],
    ['compare', 'KL5'],
    ['sides', 'KL5'],
    ['cycle', 'KL5'],
  ] as const)('refuses the layout %s', (layout, phase) => {
    expect(refusal({ layout })).toBe(`"place": the layout "${layout}" arrives in ${phase}`);
  });

  it('refuses each new field by name', () => {
    expect(refusal({ headers: ['c'] })).toBe('"place": "headers" arrives in KL4');
    expect(refusal({ direction: 'down' })).toBe('"place": "direction" arrives in KL4');
    expect(refusal({ divider: 'c' })).toBe('"place": "divider" arrives in KL5');
    expect(refusal({}, { dimmed: ['a'] })).toBe('"place": "dimmed" arrives in KL4');
    expect(refusal({}, { quiet: ['a'] })).toBe('"place": "quiet" arrives in KL4');
    expect(refusal({}, {}, { counting: true })).toBe('"place": "counting" arrives in KL4');
  });

  it('places the same picture without them', () => {
    expect(refusal({})).toBe('');
  });
});

describe('card parts that are not built yet', () => {
  it.each([['caption', 'Head of People'], ['number', 3], ['flagWidth', 200]])('refuses %s of an inline card', (name, value) => {
    const content = { title: 'Maria', [name]: value };
    expect(inlineCardContent.safeParse({ kind: 'card', ...content }).success).toBe(true);
    expect(() => expandCards([{ id: 'one', content: { kind: 'card', ...content } }])).toThrow(`"one": "${name}" of a card arrives in KL4`);
  });

  it('shows no model their names', () => {
    const { properties } = JSON.parse(JSON.stringify(agentScriptJsonSchema())) as { properties: object };
    for (const name of ['caption', 'flagWidth', 'headers', 'dimmed']) expect(JSON.stringify(properties)).not.toContain(`"${name}"`);
  });

  it('refuses to lay out a stop', () => {
    expect(() => compositeLayout({ id: 'q1', content: { kind: 'card', variant: 'stop' } }, [])).toThrow('"q1": the card variant "stop" arrives in KL5');
  });
});
