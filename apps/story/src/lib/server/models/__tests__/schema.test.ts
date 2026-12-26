import { describe, expect, it } from 'vitest';
import { agentScriptJsonSchema, outlineDraftJsonSchema, revisionDraftJsonSchema, specDraftJsonSchema } from '@visual-flow/story-core';
import { ANSWER_SCHEMAS } from '../../storyboard-run';
import { dropNulls, isClosed, toAnthropicSchema, toGeminiSchema, toOpenAiSchema, withoutNulls } from '../schema';

const sample = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  properties: {
    title: { type: 'string', minLength: 1, maxLength: 80 },
    kind: { const: 'card' },
    count: { type: 'integer', minimum: 0, exclusiveMinimum: 0 },
    items: { type: 'array', minItems: 1, items: { type: 'object', properties: { label: { type: 'string' } }, required: ['label'] } },
    look: { oneOf: [{ type: 'string', enum: ['icon', 'text'] }, { type: 'object', properties: { size: { type: 'number' } } }] },
  },
  required: ['title', 'items'],
};

function keysIn(node: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(node)) node.forEach((item) => keysIn(item, found));
  else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      found.add(key);
      if (key !== 'enum') keysIn(value, found);
    }
  }
  return found;
}

describe('isClosed', () => {
  it('accepts a schema whose objects are closed or unconstrained', () => {
    expect(isClosed(sample)).toBe(true);
  });

  it('rejects a record (an object with a value schema for any key)', () => {
    expect(isClosed({ type: 'object', additionalProperties: { type: 'number' }, propertyNames: { type: 'string' } })).toBe(false);
  });
});

describe('the schema of an update answer', () => {
  it('is open, so OpenAI and Anthropic fall back to JSON mode', () => {
    expect(toOpenAiSchema(ANSWER_SCHEMAS.update)).toBeNull();
    expect(toAnthropicSchema(ANSWER_SCHEMAS.update)).toBeNull();
  });

  it('is for new scenes the same, with hints in place of notApplied', () => {
    const { notApplied: _notApplied, ...shared } = ANSWER_SCHEMAS.update.properties as Record<string, unknown>;
    expect(ANSWER_SCHEMAS.scenes).toMatchObject({ required: ['snapshots', 'scenes'], additionalProperties: true });
    expect(ANSWER_SCHEMAS.scenes.properties).toEqual({ ...shared, hints: { type: 'object', additionalProperties: true } });
    expect(toOpenAiSchema(ANSWER_SCHEMAS.scenes)).toBeNull();
    expect(toGeminiSchema(ANSWER_SCHEMAS.scenes)).toEqual(ANSWER_SCHEMAS.scenes);
  });

  it('reaches Gemini whole: open maps, and the lists of remove', () => {
    const schema = toGeminiSchema(ANSWER_SCHEMAS.update);
    const ids = { type: 'array', items: { type: 'string' } };
    const map = { type: 'object', additionalProperties: true };
    expect(schema).toEqual(ANSWER_SCHEMAS.update);
    expect(schema.properties).toMatchObject({ templates: map, icons: map, palette: map, remove: { type: 'object', properties: { snapshots: ids, elements: ids, keyVisuals: ids } } });
  });
});

describe('toAnthropicSchema', () => {
  it('closes every object and drops numeric and length limits', () => {
    const result = toAnthropicSchema(sample);
    const keys = keysIn(result);
    for (const dropped of ['$schema', 'minLength', 'maxLength', 'minimum', 'exclusiveMinimum', 'minItems', 'oneOf']) {
      expect(keys.has(dropped)).toBe(false);
    }
    expect(result?.additionalProperties).toBe(false);
    const items = (result?.properties as Record<string, { items: { additionalProperties: unknown } }>).items;
    expect(items.items.additionalProperties).toBe(false);
  });

  it('keeps const, enum and required', () => {
    const result = toAnthropicSchema(sample) as { properties: Record<string, unknown>; required: string[] };
    expect(result.properties.kind).toEqual({ const: 'card' });
    expect(result.required).toEqual(['title', 'items']);
  });

  it('returns null for a schema with a record, so the adapter falls back to JSON-only replies', () => {
    expect(toAnthropicSchema(agentScriptJsonSchema())).toBeNull();
  });

  it('converts the outline draft schema', () => {
    expect(toAnthropicSchema(outlineDraftJsonSchema())).not.toBeNull();
  });
});

describe('toOpenAiSchema', () => {
  it('makes every property required and the optional ones nullable', () => {
    const result = toOpenAiSchema(sample) as { properties: Record<string, { anyOf?: unknown[] }>; required: string[] };
    expect(result.required).toEqual(['title', 'kind', 'count', 'items', 'look']);
    expect(result.properties.count.anyOf).toContainEqual({ type: 'null' });
    expect(result.properties.title.anyOf).toBeUndefined();
  });

  it('does not add a second null to a field that is already nullable', () => {
    const result = toOpenAiSchema({
      type: 'object',
      properties: { note: { anyOf: [{ type: 'string' }, { type: 'null' }] } },
    }) as { properties: { note: { anyOf: unknown[] } } };
    expect(result.properties.note.anyOf).toHaveLength(2);
  });

  it.each([
    ['spec draft', specDraftJsonSchema],
    ['revision', revisionDraftJsonSchema],
  ])('converts the %s schema and leaves its null fields as they are', (_name, schema) => {
    const result = toOpenAiSchema(schema());
    expect(result).not.toBeNull();
    expect(isClosed(result)).toBe(true);
    expect(JSON.stringify(result)).not.toContain('{"type":"null"},{"type":"null"}');
    const keys = keysIn(result);
    for (const dropped of ['minLength', 'maxItems', 'minimum', 'oneOf', '$ref']) expect(keys.has(dropped)).toBe(false);
    expect(JSON.stringify(result)).toContain('"say":{"minItems":1,');
  });
});

describe('toGeminiSchema', () => {
  it('keeps only the keywords Gemini lists, with const as a one-value enum', () => {
    const result = toGeminiSchema(sample) as { properties: Record<string, unknown> };
    const keys = keysIn(result);
    for (const dropped of ['$schema', 'minLength', 'maxLength', 'exclusiveMinimum', 'oneOf', 'const']) {
      expect(keys.has(dropped)).toBe(false);
    }
    expect(result.properties.kind).toEqual({ enum: ['card'] });
    expect(keys.has('minItems')).toBe(true);
  });

  it('accepts the script schema, records included', () => {
    expect(JSON.stringify(toGeminiSchema(agentScriptJsonSchema()))).not.toContain('"const"');
  });
});

describe('dropNulls', () => {
  it('removes null properties at every depth and keeps other values', () => {
    expect(dropNulls({ a: null, b: [{ c: null, d: 1 }], e: 'x' })).toEqual({ b: [{ d: 1 }], e: 'x' });
  });

  it('passes text that is not JSON through unchanged', () => {
    expect(withoutNulls('not json')).toBe('not json');
    expect(withoutNulls('{"a":null,"b":2}')).toBe('{"b":2}');
  });
});
