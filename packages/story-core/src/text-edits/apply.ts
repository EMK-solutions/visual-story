import { withTextEdits } from '../free/text-fields';
import { TEXT_STYLES, twoLineBox } from '../text-styles';
import type { Element, ElementState, Project, SlotContent, Snapshot, TextLook } from '../types';
import { partOf } from './steps';
import type { LetterPart, TextBox, TextChange, TextStep } from './types';
import { answerFieldsOf, withTemplateLinks, wordsOf } from './words';

/** The steps of an author laid over a stored project and its answer (TE, ADR-024). Pure: a project without steps is the same object. */

export interface EditedStory {
  project: Project;
  /** The answer with the author's words. */
  answer: unknown;
  /** The ids of the steps that no longer fit: their text is gone, or it is not what they were made on. */
  stale: string[];
  /** The ids of the word steps that the answer holds too. */
  inAnswer: string[];
}

interface Laid {
  project: Project;
  answer: unknown;
  isInAnswer: boolean;
}

/** Which copies have something of their own, by what it is. */
type OwnChanges = ReadonlyMap<string, ReadonlySet<string>>;

/** What a change is about: its kind, and of a stat also which letters. */
const aspectOf = (change: TextChange): string => [change.kind, partOf(change)].filter(Boolean).join('/');

const withOwn = (own: OwnChanges, { elementId, change }: TextStep): OwnChanges => new Map([...own, [aspectOf(change), new Set([...(own.get(aspectOf(change)) ?? []), elementId])]]);

/** Shares of a box that count as none when two boxes are compared. */
const SAME_SHARE = 0.005;

/** A text, and the same part of every other copy of its template. */
export function textFamily(elements: readonly Element[], element: Element): Element[] {
  const { template } = element;
  if (template === undefined) return [element];
  return elements.filter((one) => one.template?.id === template.id && one.template.part === template.part && one.content.kind === element.content.kind);
}

const withElements = (project: Project, ids: ReadonlySet<string>, change: (element: Element) => Element): Project => ({
  ...project,
  story: { ...project.story, elements: project.story.elements.map((element) => (ids.has(element.id) ? change(element) : element)) },
});

const withStates = (project: Project, ids: ReadonlySet<string>, change: (state: ElementState, id: string) => ElementState): Project => ({
  ...project,
  story: {
    ...project.story,
    snapshots: project.story.snapshots.map((snapshot): Snapshot => {
      if (!Object.keys(snapshot.states).some((id) => ids.has(id))) return snapshot;
      return { ...snapshot, states: Object.fromEntries(Object.entries(snapshot.states).map(([id, state]) => [id, ids.has(id) ? change(state, id) : state])) };
    }),
  },
});

/** A stat whose letters follow its box: both ways, so its box carries their size. */
export const isSizedStat = ({ content }: Pick<Element, 'content'>): boolean => content.kind === 'stat' && content.sizedBy === 'box';

/** A box `share` times as large about its middle. */
const scaledBox = <Box extends TextBox>(box: Box, share: number): Box => ({ ...box, x: box.x + (box.width * (1 - share)) / 2, y: box.y + (box.height * (1 - share)) / 2, width: box.width * share, height: box.height * share });

/** A box `share` times as high about its middle, or from its top. */
function scaledHeight(state: ElementState, share: number, isFromTop: boolean): ElementState {
  return { ...state, y: isFromTop ? state.y : state.y + (state.height * (1 - share)) / 2, height: state.height * share };
}

const near = (a: number, b: number, size: number): boolean => Math.abs(a - b) <= Math.abs(size) * SAME_SHARE;
const isSameBox = (a: TextBox, b: TextBox): boolean => near(a.x, b.x, b.width) && near(a.y, b.y, b.height) && near(a.width, b.width, b.width) && near(a.height, b.height, b.height);

/** The box in a picture where the text stands elsewhere: a new size goes along, a new place does not. */
function resizedAlike(state: ElementState, from: TextBox, to: TextBox): ElementState {
  const [wide, high] = [to.width / from.width, to.height / from.height];
  const isSameWidth = near(wide, 1, 1);
  const isSameHeight = near(high, 1, 1);
  return {
    ...state,
    ...(isSameWidth ? {} : { x: state.x + ((to.x - from.x) * state.width) / from.width, width: state.width * wide }),
    ...(isSameHeight ? {} : { y: state.y + ((to.y - from.y) * state.height) / from.height, height: state.height * high }),
  };
}

/** The box of a copy whose letters or lines are its own, so that its height is: it goes along with the others about its middle, a body from its top. */
function movedAlong(state: ElementState, from: TextBox, to: TextBox): ElementState | null {
  const middle = (box: TextBox): number => box.y + box.height / 2;
  const share = state.width / from.width;
  // A stat whose box was made larger for this copy has another width too.
  if (!near(share, 1, 1) && isSameBox(state, scaledBox(from, share))) return { ...state, ...scaledBox(to, share) };
  const isTop = near(state.y, from.y, from.height);
  if (!near(state.x, from.x, from.width) || !near(state.width, from.width, from.width) || !(isTop || near(middle(state), middle(from), from.height))) return null;
  const height = (state.height * to.height) / from.height;
  return { ...state, x: to.x, width: to.width, height, y: isTop ? to.y : middle(to) - height / 2 };
}

const withWords = (content: SlotContent, field: string, to: string | number): SlotContent => ({ ...content, [field]: to }) as SlotContent;

function layWords({ project, answer }: Laid, element: Element, change: Extract<TextChange, { kind: 'words' }>, isOwn: boolean): Laid | null {
  const { field, from, to } = change;
  if (typeof from !== typeof to || !wordsOf(element).some((one) => one.field === field && one.value === from)) return null;
  const { elements } = project.story;
  const found = answerFieldsOf(answer, elements, element, field, from);
  const isInTemplate = found[0]?.scope === 'template';
  // A template cannot hold other words for one copy.
  const fields = isInTemplate && isOwn ? [] : found;
  const isShared = isInTemplate && !isOwn;
  const ids = new Set((isShared ? textFamily(elements, element) : [element]).filter((one) => wordsOf(one).some((held) => held.field === field && held.value === from)).map(({ id }) => id));
  const worded = withElements(project, ids, (one) => ({ ...one, content: withWords(one.content, field, to) }));
  // A stat that counted to its number in a picture shows the new one there.
  const counted = field === 'value' && typeof to === 'number' ? withStates(worded, ids, (state) => (state.value === from ? { ...state, value: to } : state)) : worded;
  return { project: counted, answer: withTextEdits(answer, Object.fromEntries(fields.map(({ key }) => [key, to]))), isInAnswer: fields.length > 0 };
}

const isBody = ({ content }: Element): boolean => content.kind === 'text' && content.style === 'body';

/** The size of the letters of a body in its box. */
export const bodySize = ({ look }: Pick<Element, 'look'>): number => look?.text?.size ?? TEXT_STYLES.body.size;

const withLook = (element: Element, text: TextLook, part?: LetterPart): Element => {
  const field = part ?? 'text';
  return { ...element, look: { ...element.look, [field]: { ...element.look?.[field], ...text } } };
};

function layLook(project: Project, ids: ReadonlySet<string>, change: Extract<TextChange, { kind: 'weight' | 'italic' | 'align' | 'tone' }>): Project {
  if (change.kind === 'tone') return withElements(project, ids, (one) => withLook(one, { tone: change.to ?? undefined }, change.part));
  return withElements(project, ids, (one) => withLook(one, { [change.kind]: change.to }, change.kind === 'align' ? undefined : change.part));
}

function laySize(project: Project, element: Element, ids: ReadonlySet<string>, { from, to, part }: Extract<TextChange, { kind: 'size' }>): Project {
  const share = to / from;
  if (part !== undefined) {
    const look = part === 'label' ? part : undefined;
    return withElements(project, ids, (one) => withLook(one, { scale: (one.look?.[look ?? 'text']?.scale ?? 1) * share }, look));
  }
  const isFixed = isBody(element);
  if (isSizedStat(element)) return withStates(project, ids, (state) => scaledBox(state, share));
  // The letters of every other text follow the height of its box.
  const sized = isFixed ? withElements(project, ids, (one) => withLook(one, { size: bodySize(one) * share })) : project;
  return withStates(sized, ids, (state) => scaledHeight(state, share, isFixed));
}

function layLines(project: Project, element: Element, ids: ReadonlySet<string>, to: 1 | 2): Project | null {
  const { content } = element;
  if (content.kind !== 'text' || content.style === 'body') return null;
  if ((content.lines ?? 1) === to) return project;
  const share = to === 2 ? twoLineBox(content.lineHeight) : 1 / twoLineBox(content.lineHeight);
  const lined = withElements(project, ids, (one) => {
    if (one.content.kind !== 'text') return one;
    const { lines: _lines, ...rest } = one.content;
    return { ...one, content: to === 2 ? { ...rest, lines: 2 } : rest };
  });
  return withStates(lined, ids, (state) => scaledHeight(state, share, false));
}

function layBox(project: Project, { elementId, frameId }: TextStep, ids: ReadonlySet<string>, { from, to }: Extract<TextChange, { kind: 'box' }>, own: OwnChanges): Project | null {
  const state = project.story.snapshots.find(({ id }) => id === frameId)?.states[elementId];
  if (state === undefined || !isSameBox(state, from)) return null;
  const hasOwnHeight = (id: string): boolean => own.get('size')?.has(id) === true || own.get('lines')?.has(id) === true;
  return withStates(project, ids, (each, id) => (isSameBox(each, from) ? { ...each, ...to } : ((hasOwnHeight(id) ? movedAlong(each, from, to) : null) ?? resizedAlike(each, from, to))));
}

/** Whether a change of the look or the place fits the element: a stat has two texts in the middle of its box, any other text one. */
const canTake = (element: Element, change: TextChange): boolean => (isSizedStat(element) ? change.kind !== 'align' && change.kind !== 'lines' : element.content.kind === 'text' && partOf(change) === undefined);

/** The copies that a change of the look or the place reaches. */
const changedCopies = (elements: readonly Element[], element: Element, { isOwn, change }: TextStep, own: OwnChanges): Element[] =>
  isOwn ? [element] : textFamily(elements, element).filter(({ id }) => id === element.id || own.get(aspectOf(change))?.has(id) !== true);

/** One step laid on; null when it no longer fits. */
function layStep(at: Laid, step: TextStep, own: OwnChanges): Laid | null {
  const { elements } = at.project.story;
  const element = elements.find(({ id }) => id === step.elementId);
  if (element === undefined) return null;
  const { change } = step;
  if (change.kind === 'words') return layWords(at, element, change, step.isOwn === true);
  if (!canTake(element, change)) return null;
  const ids = new Set(changedCopies(elements, element, step, own).map(({ id }) => id));
  const laid = (project: Project | null): Laid | null => project && { project, answer: at.answer, isInAnswer: false };
  switch (change.kind) {
    case 'size':
      return laid(laySize(at.project, element, ids, change));
    case 'lines':
      return laid(layLines(at.project, element, ids, change.to));
    case 'box':
      return laid(layBox(at.project, step, ids, change, own));
    default:
      return laid(layLook(at.project, ids, change));
  }
}

/** The story with the steps in their order. `answer`: the parsed answer, or null when there is none. */
export function withTextSteps(project: Project, answer: unknown, steps: readonly TextStep[]): EditedStory {
  let now: Laid = { project: steps.length === 0 ? project : withTemplateLinks(project, answer), answer, isInAnswer: false };
  let own: OwnChanges = new Map();
  const [stale, inAnswer]: [string[], string[]] = [[], []];
  for (const step of steps) {
    const next = layStep(now, step, own);
    if (next === null) stale.push(step.id);
    else {
      if (next.isInAnswer) inAnswer.push(step.id);
      if (step.isOwn) own = withOwn(own, step);
      now = next;
    }
  }
  return { project: now.project, answer: now.answer, stale, inAnswer };
}

/** The steps of an edited version that still fit one made from it. Words that its answer has already no longer fit, so they stay behind by themselves. */
export function carriedTextSteps(next: { project: Project; answer: unknown }, steps: readonly TextStep[]): TextStep[] {
  if (steps.length === 0) return [];
  const { stale } = withTextSteps(next.project, next.answer, steps);
  return steps.filter(({ id }) => !stale.includes(id));
}

/**
 * The story with only the words that its answer can hold: what a model is sent and what is made from this version without
 * one. The two stay alike, so a key frame that is kept is drawn as its answer says.
 */
export function withTextStepsInAnswer(project: Project, answer: unknown, steps: readonly TextStep[]): Pick<EditedStory, 'project' | 'answer'> {
  if (!steps.some(({ change }) => change.kind === 'words')) return { project, answer };
  const { inAnswer } = withTextSteps(project, answer, steps);
  return withTextSteps(project, answer, steps.filter(({ id }) => inAnswer.includes(id)));
}
