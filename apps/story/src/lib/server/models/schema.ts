/**
 * Each provider accepts a different part of JSON Schema. These pure functions
 * turn the schema story-core produces (zod's `toJSONSchema`) into the part a
 * provider takes. story-core still checks every reply, so dropping a keyword
 * only loosens what the provider enforces, never what the story accepts.
 */

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Applies `visit` to every sub-schema, bottom-up, returning a new tree. */
function mapSchema(node: unknown, visit: (schema: Json) => Json): unknown {
  if (Array.isArray(node)) return node.map((item) => mapSchema(item, visit));
  if (!isObject(node)) return node;
  const next: Json = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === 'properties' && isObject(value)) {
      next[key] = Object.fromEntries(Object.entries(value).map(([name, sub]) => [name, mapSchema(sub, visit)]));
    } else if (key === 'enum' || key === 'const' || key === 'required') {
      next[key] = value;
    } else {
      next[key] = mapSchema(value, visit);
    }
  }
  return visit(next);
}

/** Whether every object is closed (`additionalProperties` false or absent), so a strict mode can take it. */
export function isClosed(schema: unknown): boolean {
  if (Array.isArray(schema)) return schema.every(isClosed);
  if (!isObject(schema)) return true;
  if ('additionalProperties' in schema && schema.additionalProperties !== false) return false;
  if ('propertyNames' in schema) return false;
  return Object.entries(schema).every(([key, value]) => key === 'enum' || key === 'const' || isClosed(value));
}

const STRICT_DROPPED = [
  '$schema',
  'minLength',
  'maxLength',
  'pattern',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'minItems',
  'maxItems',
  'uniqueItems',
  'default',
  'propertyNames',
];

function withoutKeys(schema: Json, keys: readonly string[]): Json {
  return Object.fromEntries(Object.entries(schema).filter(([key]) => !keys.includes(key)));
}

function isObjectSchema(schema: Json): boolean {
  return schema.type === 'object' || isObject(schema.properties);
}

/**
 * Anthropic structured outputs: closed objects, no numeric or length limits, `oneOf` read as `anyOf`.
 * Returns null when the schema has an open object (a record), which a strict mode cannot express.
 */
export function toAnthropicSchema(schema: Json): Json | null {
  return toStrictSchema(schema, STRICT_DROPPED);
}

function toStrictSchema(schema: Json, dropped: readonly string[]): Json | null {
  if (!isClosed(schema)) return null;
  return mapSchema(schema, (node) => {
    const next = withoutKeys(node, dropped);
    if ('oneOf' in next) {
      next.anyOf = next.oneOf;
      delete next.oneOf;
    }
    if (isObjectSchema(next)) next.additionalProperties = false;
    return next;
  }) as Json;
}

function nullable(schema: Json): Json {
  if (schema.type === 'null') return schema;
  if (Array.isArray(schema.anyOf)) {
    const hasNull = schema.anyOf.some((option) => isObject(option) && option.type === 'null');
    return hasNull ? schema : { ...schema, anyOf: [...schema.anyOf, { type: 'null' }] };
  }
  return { anyOf: [schema, { type: 'null' }] };
}

/**
 * OpenAI strict mode: as for Anthropic, but it enforces `minItems`, and every property must be required.
 * Optional properties become required but nullable; `dropNulls` removes the nulls from the reply.
 */
export function toOpenAiSchema(schema: Json): Json | null {
  const base = toStrictSchema(schema, STRICT_DROPPED.filter((key) => key !== 'minItems'));
  if (!base) return null;
  return mapSchema(base, (node) => {
    if (!isObject(node.properties)) return node;
    const required = new Set(Array.isArray(node.required) ? (node.required as string[]) : []);
    const properties = Object.fromEntries(
      Object.entries(node.properties).map(([name, sub]) => [
        name,
        required.has(name) || !isObject(sub) ? sub : nullable(sub),
      ]),
    );
    return { ...node, properties, required: Object.keys(properties) };
  }) as Json;
}

const GEMINI_KEYS = new Set([
  '$id',
  '$defs',
  '$ref',
  '$anchor',
  'type',
  'format',
  'title',
  'description',
  'enum',
  'items',
  'prefixItems',
  'minItems',
  'maxItems',
  'minimum',
  'maximum',
  'anyOf',
  'properties',
  'additionalProperties',
  'required',
  'propertyOrdering',
]);

/** Gemini's `responseJsonSchema`: only the keywords it lists; `const` becomes a one-value `enum`, `oneOf` becomes `anyOf`. */
export function toGeminiSchema(schema: Json): Json {
  return mapSchema(schema, (node) => {
    const next: Json = { ...node };
    if ('const' in next) {
      next.enum = [next.const];
      delete next.const;
    }
    if ('oneOf' in next) {
      next.anyOf = next.oneOf;
      delete next.oneOf;
    }
    return Object.fromEntries(Object.entries(next).filter(([key]) => GEMINI_KEYS.has(key)));
  }) as Json;
}

/** Removes null-valued properties everywhere, for replies to a schema that made optional fields nullable. */
export function dropNulls(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(dropNulls);
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, item]) => item !== null)
      .map(([key, item]) => [key, dropNulls(item)]),
  );
}

/** Reparses a JSON reply with nulls dropped; a reply that is not JSON passes through for story-core to report. */
export function withoutNulls(text: string): string {
  try {
    return JSON.stringify(dropNulls(JSON.parse(text)));
  } catch {
    return text;
  }
}
