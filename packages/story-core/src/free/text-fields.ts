/**
 * The text fields of a free (spec v3) answer: the words the engine measures and the stage draws, each at its
 * place in the answer, and a copy of the answer with new words written there (TM P7, `story/text-and-fonts.md`,
 * *Live text edits*). Pure: the answer is never changed.
 *
 * A field's key is its path from the answer's root, joined by `/`: an object key as `encodeURIComponent(key)`,
 * an array item that is a record with an id as `#` + the encoded id, any other array item as its index.
 */

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const isId = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

/** Where a text field is written: an element's own words (its content, its panel's children or its template's `with`), a template's own words (shared by every element that uses it), or a picture's `texts` (new words of a header text from that picture on). */
export type TextFieldScope = 'element' | 'template' | 'picture';

export interface AnswerTextField {
  /** Its address in the answer, stable when elements are reordered. */
  key: string;
  /** The value as written: words, or a figure's number. */
  value: string | number;
  scope: TextFieldScope;
  /** The top-level elements of the answer that draw it (one for `element` and `picture`; every user for `template`). */
  elementIds: readonly string[];
  /** `template`: the template's name. */
  template?: string;
  /** `picture`: the snapshot whose `texts` holds it. */
  snapshotId?: string;
  /** What to call it in the inspector. */
  label: string;
}

/** New values by field key. */
export type TextEdits = Readonly<Record<string, string | number>>;

const SLOT = /\{\{\s*([A-Za-z][\w-]*)\s*\}\}/g;
/** As deep as `templates.ts` goes. */
const MAX_DEPTH = 4;
const SEPARATOR = '/';
const LABEL_JOIN = ' › ';

const ONE_LINE_KEYS = new Map<string, readonly string[]>([
  ['text', ['text']],
  ['chip', ['text']],
  ['lane', ['title']],
  ['figure', ['label', 'prefix', 'suffix']],
  ['stat', ['label', 'prefix', 'suffix']],
]);
const PRESET_KEYS = ['title', 'name', 'caption', 'sublabel', 'role', 'state', 'note', 'price', 'per', 'badge', 'label', 'prefix', 'suffix'] as const;
const NUMBER_KINDS = new Set(['figure', 'stat']);

/** One step of a path: its encoded form, and its words in a label (null: left out). */
interface Seg {
  enc: string;
  label: string | null;
}
const prop = (name: string, isShown = true): Seg => ({ enc: encodeURIComponent(name), label: isShown ? name : null });
const idSeg = (id: string): Seg => ({ enc: `#${encodeURIComponent(id)}`, label: id });
const indexSeg = (index: number): Seg => ({ enc: String(index), label: String(index + 1) });
const CONTENT = prop('content', false);
const CHILDREN = prop('children', false);
const WITH = prop('with', false);

interface Hit {
  rel: Seg[];
  value: string | number;
}

/** The records of an array that have an id, the first of each id. */
function uniqueById(list: unknown): Json[] {
  const seen = new Set<string>();
  const out: Json[] = [];
  for (const item of Array.isArray(list) ? list : []) {
    if (!isRecord(item) || !isId(item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

/** The words and numbers a content record holds at the keys of its kind (D2's table), slots included. */
function ownValues(content: Json, base: Seg[]): Hit[] {
  const kind = typeof content.kind === 'string' ? content.kind : '';
  const isPreset = kind === 'panel' && typeof content.preset === 'string';
  const stringKeys = isPreset ? PRESET_KEYS : (ONE_LINE_KEYS.get(kind) ?? []);
  const hits: Hit[] = [];
  for (const key of stringKeys) {
    const value = content[key];
    if (typeof value === 'string') hits.push({ rel: [...base, prop(key)], value });
  }
  if ((isPreset || NUMBER_KINDS.has(kind)) && typeof content.value === 'number' && Number.isFinite(content.value)) hits.push({ rel: [...base, prop('value')], value: content.value });
  if (isPreset && Array.isArray(content.features)) {
    content.features.forEach((feature, index) => {
      if (typeof feature === 'string') hits.push({ rel: [...base, prop('features'), indexSeg(index)], value: feature });
    });
  }
  return hits;
}

const slotsIn = (value: string): string[] => [...value.matchAll(SLOT)].map((match) => match[1] ?? '');
const panelChildren = (content: Json): Json[] => (content.kind === 'panel' ? uniqueById(content.children) : []);

/** The slot names of a template that stand in words or numbers (`with.icon`, `with.tone` are not). */
function textSlots(name: string, templates: Json, depth: number): Set<string> {
  const template = templates[name];
  const out = new Set<string>();
  if (depth > MAX_DEPTH || !isRecord(template) || !isRecord(template.content)) return out;
  collectSlots(template.content, templates, depth, out);
  return out;
}

function collectSlots(content: Json, templates: Json, depth: number, out: Set<string>): void {
  for (const hit of ownValues(content, [])) if (typeof hit.value === 'string') slotsIn(hit.value).forEach((slot) => out.add(slot));
  for (const child of panelChildren(content)) {
    if (typeof child.use === 'string' && !isRecord(child.content)) {
      const target = textSlots(child.use, templates, depth + 1);
      if (!isRecord(child.with)) continue;
      for (const [name, value] of Object.entries(child.with)) if (target.has(name) && typeof value === 'string') slotsIn(value).forEach((slot) => out.add(slot));
    } else if (isRecord(child.content)) collectSlots(child.content, templates, depth, out);
  }
}

/** A value an author may change: words with no slot, or a finite number. */
const isEditable = (value: unknown): value is string | number => (typeof value === 'string' && !value.includes('{{')) || (typeof value === 'number' && Number.isFinite(value));

/** The fields of an element-like node (a top-level element, a template or a panel child), paths relative to it. */
function nodeHits(node: Json, base: Seg[], templates: Json): Hit[] {
  if (isRecord(node.content)) return contentHits(node.content, [...base, CONTENT], templates);
  if (typeof node.use !== 'string' || !isRecord(node.with)) return [];
  const slots = textSlots(node.use, templates, 0);
  return Object.entries(node.with).filter(([name, value]) => slots.has(name) && isEditable(value)).map(([name, value]) => ({ rel: [...base, WITH, prop(name)], value: value as string | number }));
}

function contentHits(content: Json, base: Seg[], templates: Json): Hit[] {
  const own = ownValues(content, base).filter((hit) => isEditable(hit.value));
  const nested = panelChildren(content).flatMap((child) => nodeHits(child, [...base, CHILDREN, idSeg(String(child.id))], templates));
  return [...own, ...nested];
}

/** Whether a template is `target`, or uses it through other templates. */
function reaches(name: string, target: string, templates: Json, depth: number): boolean {
  if (name === target) return true;
  const template = templates[name];
  if (depth >= MAX_DEPTH || !isRecord(template) || !isRecord(template.content)) return false;
  return panelChildren(template.content).some((child) => nodeUses(child, target, templates, depth + 1));
}

/** Whether a node uses `target`; a node with its own content draws that content, so its `use` is not followed (as `nodeHits`). */
function nodeUses(node: Json, target: string, templates: Json, depth: number): boolean {
  if (typeof node.use === 'string' && !isRecord(node.content) && reaches(node.use, target, templates, depth)) return true;
  return isRecord(node.content) && panelChildren(node.content).some((child) => nodeUses(child, target, templates, depth));
}

const joinKey = (prefix: string, rel: readonly Seg[]): string => [prefix, ...rel.map((seg) => seg.enc)].join(SEPARATOR);
const relLabel = (rel: readonly Seg[]): string => rel.flatMap((seg) => (seg.label === null ? [] : [seg.label])).join(LABEL_JOIN);

/** The text fields of a spec v3 (or free) answer, in written order: elements (depth first through panel children), then templates (in key order), then pictures' `texts`. `[]` for anything that is not an answer. */
export function answerTextFields(answer: unknown): AnswerTextField[] {
  if (!isRecord(answer)) return [];
  const templates = isRecord(answer.templates) ? answer.templates : {};
  const elements = uniqueById(answer.elements);
  const fields: AnswerTextField[] = [];
  for (const element of elements) {
    const id = String(element.id);
    for (const hit of nodeHits(element, [], templates)) {
      fields.push({ key: joinKey(`elements${SEPARATOR}${idSeg(id).enc}`, hit.rel), value: hit.value, scope: 'element', elementIds: [id], label: relLabel(hit.rel) });
    }
  }
  for (const [name, template] of Object.entries(templates)) {
    if (!isRecord(template) || !isRecord(template.content)) continue;
    const users = elements.filter((element) => nodeUses(element, name, templates, 0)).map((element) => String(element.id));
    for (const hit of nodeHits(template, [], templates)) {
      fields.push({ key: joinKey(`templates${SEPARATOR}${encodeURIComponent(name)}`, hit.rel), value: hit.value, scope: 'template', elementIds: users, template: name, label: `template ${name}${LABEL_JOIN}${relLabel(hit.rel)}` });
    }
  }
  for (const snapshot of uniqueById(answer.snapshots)) {
    if (!isRecord(snapshot.texts)) continue;
    const snapshotId = String(snapshot.id);
    for (const [textId, words] of Object.entries(snapshot.texts)) {
      if (typeof words !== 'string') continue;
      const key = [`snapshots`, idSeg(snapshotId).enc, 'texts', encodeURIComponent(textId)].join(SEPARATOR);
      fields.push({ key, value: words, scope: 'picture', elementIds: [textId], snapshotId, label: `${textId} in picture ${snapshotId}` });
    }
  }
  return fields;
}

function indexIn(list: readonly unknown[], seg: string): number {
  if (seg.startsWith('#')) {
    const id = decodeURIComponent(seg.slice(1));
    return list.findIndex((item) => isRecord(item) && item.id === id);
  }
  return /^\d+$/.test(seg) ? Number(seg) : -1;
}

/** `node` with `value` written at `segs`, copied along the path; `node` itself when the path does not resolve. */
function setAt(node: unknown, segs: readonly string[], value: string | number): unknown {
  const [head, ...rest] = segs;
  if (head === undefined) return value;
  if (Array.isArray(node)) {
    const index = indexIn(node, head);
    if (index < 0 || index >= node.length) return node;
    const copy = [...node];
    copy[index] = setAt(node[index], rest, value);
    return copy;
  }
  if (!isRecord(node)) return node;
  const name = decodeURIComponent(head);
  return Object.hasOwn(node, name) ? { ...node, [name]: setAt(node[name], rest, value) } : node;
}

/** The answer with `edits` written at their fields, copied along each path (the input is never changed); `answer` itself (the same object) when no edit applies. An edit applies when its key is a field of `answerTextFields(answer)`, its value has the field's type (string or number) and differs from it. */
export function withTextEdits(answer: unknown, edits: TextEdits): unknown {
  const keys = Object.keys(edits);
  if (keys.length === 0) return answer;
  const fields = new Map(answerTextFields(answer).map((field) => [field.key, field]));
  let out = answer;
  for (const key of keys) {
    const field = fields.get(key);
    const to = edits[key];
    if (field === undefined || to === undefined || typeof to !== typeof field.value || to === field.value) continue;
    if (typeof to === 'number' && !Number.isFinite(to)) continue;
    out = setAt(out, key.split(SEPARATOR), to);
  }
  return out;
}
