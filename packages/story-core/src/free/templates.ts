/**
 * Templates of a free scene: the model writes an element once with slots (`{{title}}`, `{{icon}}`)
 * and makes elements from it that fill the slots with their own values:
 *
 *   "templates": { "task": { "tone": "{{tone}}", "content": { "kind": "panel", … "{{title}}" … } } }
 *   { "id": "login", "use": "task", "with": { "title": "Login", "tone": "positive" } }
 *
 * A slot that is a whole string takes the value as it is (a number stays a number); a slot inside
 * words is replaced by the value's text. Ids inside a template are prefixed with the element's id
 * (`login--name`), and so are the references to them, so every copy has ids of its own. What the
 * element writes beside `use` (its tone, look) wins over the template. Templates may be used inside
 * a panel's children and may use other templates.
 */

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const SLOT = /\{\{\s*([A-Za-z][\w-]*)\s*\}\}/g;
const WHOLE_SLOT = /^\{\{\s*([A-Za-z][\w-]*)\s*\}\}$/;
/** Keys whose string values are ids of elements, so they follow a renamed id. */
const ID_KEYS = new Set(['id', 'fromId', 'toId', 'parentId']);
const MAX_DEPTH = 4;

export interface TemplateResult {
  elements: Json[];
  faults: string[];
}

/** The ids defined anywhere inside a value. */
function definedIds(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((item) => definedIds(item, out));
  else if (isRecord(value)) {
    if (typeof value.id === 'string') out.add(value.id);
    Object.values(value).forEach((item) => definedIds(item, out));
  }
  return out;
}

/** A copy of a template with its slots filled and its own ids prefixed. */
function filled(value: unknown, values: Json, rename: (id: string) => string, missing: Set<string>, key?: string): unknown {
  if (typeof value === 'string') {
    const whole = WHOLE_SLOT.exec(value);
    if (whole) {
      const name = whole[1] ?? '';
      if (!(name in values)) missing.add(name);
      return values[name];
    }
    const text = value.replace(SLOT, (_, name: string) => {
      if (!(name in values)) missing.add(name);
      return String(values[name] ?? '');
    });
    return key && ID_KEYS.has(key) ? rename(text) : text;
  }
  if (Array.isArray(value)) return value.map((item) => filled(item, values, rename, missing, key === 'ids' ? 'id' : undefined));
  if (isRecord(value)) return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined).map(([name, item]) => [name, filled(item, values, rename, missing, name)]));
  return value;
}

/** Removes keys whose value is undefined (an optional slot left out), deep. */
function pruned(value: unknown): unknown {
  if (Array.isArray(value)) return value.filter((item) => item !== undefined).map(pruned);
  if (isRecord(value)) return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined).map(([name, item]) => [name, pruned(item)]));
  return value;
}

function instance(element: Json, templates: Json, faults: string[], depth: number): Json {
  const id = String(element.id);
  const name = String(element.use);
  const template = templates[name];
  if (!isRecord(template)) {
    faults.push(`Element "${id}" uses the template "${name}", which does not exist${Object.keys(templates).length > 0 ? `; the templates are ${Object.keys(templates).join(', ')}` : ''}.`);
    return element;
  }
  const own = definedIds(template);
  const values = isRecord(element.with) ? element.with : {};
  const missing = new Set<string>();
  const copy = pruned(filled(template, values, (ref) => (own.has(ref) ? `${id}--${ref}` : ref), missing)) as Json;
  const { use: _use, with: _with, ...rest } = element;
  const look = isRecord(copy.look) || isRecord(rest.look) ? { look: { ...(isRecord(copy.look) ? copy.look : {}), ...(isRecord(rest.look) ? rest.look : {}) } } : {};
  if (missing.size > 0) faults.push(`Element "${id}" leaves slots of the template "${name}" empty: ${[...missing].join(', ')}. Give them in "with".`);
  return expandOne({ ...copy, ...rest, ...look, id }, templates, faults, depth + 1);
}

function expandOne(element: Json, templates: Json, faults: string[], depth: number): Json {
  if (depth > MAX_DEPTH) {
    faults.push(`Element "${String(element.id)}": templates are used more than ${MAX_DEPTH} deep.`);
    return element;
  }
  if (typeof element.use === 'string') return instance(element, templates, faults, depth);
  const content = isRecord(element.content) ? element.content : undefined;
  if (!content || !Array.isArray(content.children)) return element;
  return { ...element, content: { ...content, children: content.children.map((child) => (isRecord(child) ? expandOne(child, templates, faults, depth) : child)) } };
}

/** The elements of a scene with every use of a template replaced by its filled copy. */
export function expandTemplates(elements: readonly Json[], templates: unknown): TemplateResult {
  const known = isRecord(templates) ? templates : {};
  const faults: string[] = [];
  return { elements: elements.map((element) => expandOne(element, known, faults, 0)), faults };
}
