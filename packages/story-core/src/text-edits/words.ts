import { isVersionOf } from '../areas/texts';
import { answerTextFields, type AnswerTextField } from '../free/text-fields';
import type { Element, Project, SlotContent } from '../types';
import { WORD_FIELDS, type WordField } from './types';

/** Which words of an element an author can change, and where a model's answer holds them. Pure. */

const PART_MARK = '--';
const SLOT = /^\{\{\s*([A-Za-z][\w-]*)\s*\}\}$/;

const FIELDS: Partial<Record<SlotContent['kind'], readonly WordField[]>> = {
  text: ['text'],
  chip: ['text'],
  lane: ['title'],
  shape: ['label'],
  stat: ['value', 'label', 'prefix', 'suffix'],
};

/** The words an element holds itself, by field; those it leaves out are not there. */
export function wordsOf({ content }: Pick<Element, 'content'>): { field: WordField; value: string | number }[] {
  const held = content as unknown as Readonly<Record<string, unknown>>;
  return (FIELDS[content.kind] ?? []).flatMap((field) => {
    const value = held[field];
    return typeof value === 'string' || typeof value === 'number' ? [{ field, value }] : [];
  });
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const isWordField = (name: string): name is WordField => WORD_FIELDS.some((field) => field === name);

/** What the engine calls the element that draws a field, below its owner (`''`: the owner itself), and the field of its content. */
function drawnAt(key: string): { part: string; field: WordField } | null {
  const [, , ...rel] = key.split('/').map(decodeURIComponent);
  const ids = rel.filter((seg) => seg.startsWith('#')).map((seg) => seg.slice(1));
  const last = rel.at(-1) ?? '';
  if (rel.includes('with') || rel.includes('features') || last === '') return null;
  return { part: ids.join(PART_MARK), field: isWordField(last) ? last : 'text' };
}

const joined = (...ids: string[]): string => ids.filter((id) => id !== '').join(PART_MARK);

/** Whether a field written in place draws `field` of the element called `id`. A preset's word is a text of its own, called after its key. */
function isDrawnBy(key: string, owner: string, id: string, field: WordField): boolean {
  const at = drawnAt(key);
  if (at === null) return false;
  const holder = joined(owner, at.part);
  const name = decodeURIComponent(key.split('/').at(-1) ?? '');
  return (holder === id && at.field === field && name === field) || (field === 'text' && joined(holder, name) === id);
}

/** The template of an element. Stories stored before elements kept it: worked out from what the answer uses. */
function templateOf(answer: Json, { id, template }: Element): Element['template'] {
  if (template !== undefined) return template;
  const written: readonly unknown[] = Array.isArray(answer.elements) ? answer.elements : [];
  for (const one of written) {
    if (!isRecord(one) || typeof one.id !== 'string' || typeof one.use !== 'string' || isRecord(one.content)) continue;
    if (id === one.id) return { id: one.use };
    if (id.startsWith(`${one.id}${PART_MARK}`)) return { id: one.use, part: id.slice(one.id.length + PART_MARK.length) };
  }
  return undefined;
}

/**
 * The story with its elements' templates, for one stored before elements kept them. Any other story is the same object.
 * `answer`: parsed.
 */
export function withTemplateLinks(project: Project, answer: unknown): Project {
  if (!isRecord(answer) || !isRecord(answer.templates)) return project;
  const { elements } = project.story;
  if (elements.some(({ template }) => template !== undefined)) return project;
  const linked = elements.map((element) => {
    const template = templateOf(answer, element);
    return template === undefined ? element : { ...element, template };
  });
  return linked.some((element, index) => element !== elements[index]) ? { ...project, story: { ...project.story, elements: linked } } : project;
}

/** The slot that a part of a template shows alone, such as `name` for `"{{name}}"`. */
function slotOf(answer: Json, template: Element['template']): string | undefined {
  if (template === undefined || !isRecord(answer.templates)) return undefined;
  const of = answer.templates[template.id];
  const words = isRecord(of) ? templateWords(of, template.part ?? '') : undefined;
  return words === undefined ? undefined : SLOT.exec(words)?.[1];
}

/** The words a template writes for one of its parts. */
function templateWords(node: Json, part: string): string | undefined {
  const { content } = node;
  if (!isRecord(content)) return undefined;
  if (part === '') return typeof content.text === 'string' ? content.text : undefined;
  const own = content[part];
  if (typeof own === 'string') return own;
  for (const child of Array.isArray(content.children) ? content.children : []) {
    if (!isRecord(child) || typeof child.id !== 'string') continue;
    if (part === child.id) return templateWords(child, '');
    if (part.startsWith(`${child.id}${PART_MARK}`)) return templateWords(child, part.slice(child.id.length + PART_MARK.length));
  }
  return undefined;
}

/** The element and those around it, nearest first. */
function withOuter(elements: readonly Element[], element: Element): string[] {
  const ids = [element.id];
  let { parentId } = element;
  while (parentId !== undefined && !ids.includes(parentId)) {
    ids.push(parentId);
    const outer: string = parentId;
    parentId = elements.find(({ id }) => id === outer)?.parentId;
  }
  return ids;
}

/**
 * The fields of the answer that hold these words of an element; [] when there is none, or it cannot be told which. More than
 * one only for a wording that several pictures write alike.
 */
export function answerFieldsOf(answer: unknown, elements: readonly Element[], element: Element, field: WordField, value: string | number): AnswerTextField[] {
  if (!isRecord(answer)) return [];
  const alike = answerTextFields(answer).filter((one) => one.value === value);
  const owners = withOuter(elements, element);
  const own = alike.filter(({ key, scope, elementIds }) => scope === 'element' && owners.includes(elementIds[0] ?? '') && isDrawnBy(key, elementIds[0] ?? '', element.id, field));
  if (own.length > 0) return own.slice(0, 1);
  const { template } = element;
  const inTemplate = alike.filter(({ key, scope, template: name }) => scope === 'template' && name === template?.id && isDrawnBy(key, '', template?.part ?? '', field));
  if (inTemplate.length > 0) return inTemplate.slice(0, 1);
  const slot = slotOf(answer, templateOf(answer, element));
  const inSlot = alike.filter(({ key, scope, elementIds }) => scope === 'element' && owners.includes(elementIds[0] ?? '') && slot !== undefined && key.endsWith(`/with/${encodeURIComponent(slot)}`));
  if (inSlot.length === 1) return inSlot;
  return alike.filter(({ scope, elementIds }) => scope === 'picture' && field === 'text' && isVersionOf(element.id, elementIds[0] ?? ''));
}
