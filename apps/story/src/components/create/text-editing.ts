import {
  bodyNeed,
  isSizedStat,
  letterSize,
  localBox,
  statLines,
  statPartOf,
  statText,
  parseAnswer,
  textAlignOf,
  textFamily,
  textFits,
  textKindOf,
  textPlace,
  textReach,
  textWeight,
  TEXT_SIZE_RANGE,
  TEXT_TONES,
  withTextSteps,
  wordsAreShared,
  wordsOf,
  type Element,
  type LetterLook,
  type Measuring,
  type Project,
  type StatContent,
  type StatLine,
  type StatPart,
  type TextAlign,
  type TextBox,
  type TextChange,
  type TextPlace,
  type TextStep,
  type TextTone,
  type WordField,
} from '@visual-flow/story-core';

/** What an author can change on a text of a key frame, and what a change does (TE). Pure. */

/** A text of the frame shown as the controls need it. */
export interface EditableText {
  element: Element;
  frameId: string;
  /** Which text of a number with a label; absent for any other text. */
  part?: StatPart;
  words: { field: WordField; value: string | number }[];
  /** Null: only its words can be changed. */
  style: TextStyleNow | null;
}

export interface TextStyleNow {
  isBold: boolean;
  isItalic: boolean;
  /** Null: the colour it has by itself. */
  tone: TextTone | null;
  /** Of a number or its label: the place of both. */
  place: TextPlace;
  /** The letters in pixels of the output, whole. */
  size: number;
  /** Null: always in the middle, as a number and its label. */
  align: TextAlign | null;
  isBody: boolean;
}

const BOLD_FROM = 600;
const MAP_KINDS: readonly string[] = ['map', 'map-region', 'marker'];

const elementOf = (project: Project, id: string): Element | undefined => project.story.elements.find((element) => element.id === id);

/** The size and place of a label on a map follow the map. */
const isOnMap = (project: Project, { parentId }: Element): boolean => parentId !== undefined && MAP_KINDS.includes(elementOf(project, parentId)?.content.kind ?? '');

const isTextTone = (tone: unknown): tone is TextTone => TEXT_TONES.some((one) => one === tone);

/** The two texts of a stat in a box, with the sizes the author gave them. */
const statRows = (content: StatContent, { look }: Element, { width, height }: TextBox, measuring?: Measuring): { number: StatLine; label: StatLine | null } =>
  statLines(content, width, height, measuring, { number: look?.text?.scale, label: look?.label?.scale });

/** Both texts of a stat are bold by themselves. */
function statStyleOf(project: Project, frameId: string, element: Element, content: StatContent, part: StatPart): TextStyleNow | null {
  const place = isSizedStat(element) ? textPlace(project, frameId, element.id) : null;
  // Compared with itself later: any measurer gives the same shares.
  const line = place && statRows(content, element, place.world)[part];
  if (!place || !line) return null;
  const look: LetterLook | undefined = part === 'label' ? element.look?.label : element.look?.text;
  return { place, size: Math.max(1, Math.round(line.font * place.zoom)), isBold: look?.weight !== 'regular', isItalic: look?.italic === true, tone: isTextTone(look?.tone) ? look.tone : null, align: null, isBody: false };
}

function styleOf(project: Project, frameId: string, element: Element, part: StatPart): TextStyleNow | null {
  const { content, look } = element;
  if (isOnMap(project, element)) return null;
  if (content.kind === 'stat') return statStyleOf(project, frameId, element, content, part);
  if (content.kind !== 'text') return null;
  const place = textPlace(project, frameId, element.id);
  const letters = place && letterSize(element, place.world);
  if (!place || !letters) return null;
  const isBody = content.style === 'body';
  const byHand = look?.text;
  const weight = byHand?.weight ?? look?.weight;
  return {
    place,
    size: Math.max(1, Math.round(letters * place.zoom)),
    isBold: isBody ? byHand?.weight === 'bold' : textWeight(textKindOf(content), weight) >= BOLD_FROM,
    isItalic: byHand?.italic === true,
    align: content.style === undefined ? (byHand?.align ?? 'center') : textAlignOf(project.story.elements, element),
    tone: isTextTone(byHand?.tone) ? byHand.tone : null,
    isBody,
  };
}

const partOfField = (field: WordField): StatPart => (field === 'label' ? 'label' : 'number');

/** Whether an element is a number and a label that are edited as two texts. */
const isPair = (element: Element): boolean => isSizedStat(element) && element.content.kind === 'stat' && element.content.label !== '';

/** Null for an element that holds no words of its own. `part`: which text of a number with a label, the number when omitted. */
export function editableText(project: Project, frameId: string, elementId: string, part: StatPart = 'number'): EditableText | null {
  const element = elementOf(project, elementId);
  const words = element ? wordsOf(element) : [];
  if (!element || words.length === 0) return null;
  if (!isPair(element)) return { element, frameId, words, style: styleOf(project, frameId, element, 'number') };
  return { element, frameId, part, words: words.filter(({ field }) => partOfField(field) === part), style: styleOf(project, frameId, element, part) };
}

/** A change of the letters as one of the text it is made on. */
export function changeOf({ element, part }: Pick<EditableText, 'element' | 'part'>, change: TextChange): TextChange {
  if (change.kind === 'size') return isSizedStat(element) ? { ...change, part: part ?? 'number' } : change;
  return part === 'label' && (change.kind === 'weight' || change.kind === 'italic' || change.kind === 'tone') ? { ...change, part } : change;
}

/** Whether a step changed this text of its element: the place, and the size of steps made on both, belong to the number and to the label. */
function isStepOn(part: StatPart | undefined, { change }: TextStep): boolean {
  if (part === undefined || change.kind === 'box') return true;
  if (change.kind === 'words') return partOfField(change.field) === part;
  return (statPartOf(change) ?? (change.kind === 'size' ? part : 'number')) === part;
}

/** Whether a step was made for this copy alone, on this text of it. */
export const isOwnStep = (step: TextStep, { element, part }: Pick<EditableText, 'element' | 'part'>): boolean => step.isOwn === true && step.elementId === element.id && isStepOn(part, step);

/** One of the words of a text where it stands on the picture. */
export interface WordPlace {
  field: WordField;
  value: string | number;
  /** In shares of the view. */
  box: TextBox;
  /** The letters in pixels of the output; null: unknown. */
  size: number | null;
}

/** Where the words of a text stand: the number and the label of a stat each in a place of their own, as wide as their words when the box is not. */
export function wordPlaces(measuring: Measuring, project: Project, { element, frameId, words, style }: EditableText): WordPlace[] {
  const place = textPlace(project, frameId, element.id);
  if (!place) return [];
  const { view, world, zoom } = place;
  const { content } = element;
  if (content.kind !== 'stat') return words.slice(0, 1).map((word) => ({ ...word, box: view, size: style?.size ?? null }));
  const { number, label } = statRows(content, element, world, measuring);
  return words.flatMap((word) => {
    const line = word.field === 'value' ? number : word.field === 'label' ? label : null;
    if (!line) return [];
    const width = view.width * Math.max(1, line.width / world.width);
    return [{ ...word, box: { x: view.x + (view.width - width) / 2, width, y: view.y + (line.y / world.height) * view.height, height: (line.height / world.height) * view.height }, size: line.font * zoom }];
  });
}

/** One text of a number with a label, as the picture marks it. */
export interface TextRow {
  part: StatPart;
  name: string;
  /** In shares of the view. */
  box: TextBox;
}

/** The two texts of a number with a label, from the top; none for any other element. */
export function textRows(measuring: Measuring, project: Project, frameId: string, elementId: string): TextRow[] {
  const element = elementOf(project, elementId);
  if (!element || !isPair(element) || element.content.kind !== 'stat') return [];
  const { content } = element;
  return wordPlaces(measuring, project, { element, frameId, words: wordsOf(element), style: null }).map(({ field, box }) => {
    const part = partOfField(field);
    return { part, name: part === 'label' ? content.label : statText(content), box };
  });
}

/** All that both texts take up; null for any other element. */
function pairBox(measuring: Measuring, project: Project, frameId: string, elementId: string): TextBox | null {
  const boxes = textRows(measuring, project, frameId, elementId).map(({ box }) => box);
  if (boxes.length === 0) return null;
  const [x, y] = [Math.min(...boxes.map((box) => box.x)), Math.min(...boxes.map((box) => box.y))];
  return { x, y, width: Math.max(...boxes.map((box) => box.x + box.width)) - x, height: Math.max(...boxes.map((box) => box.y + box.height)) - y };
}

/** The one nearest to a height in the view. */
export function nearestTo<Place extends { box: TextBox }>(places: readonly Place[], y: number): Place | undefined {
  const away = ({ box }: Place): number => Math.max(box.y - y, y - box.y - box.height, 0);
  return [...places].sort((a, b) => away(a) - away(b))[0];
}

/** A size inside what letters may have. */
export const withinSizes = (size: number): number => Math.min(TEXT_SIZE_RANGE.max, Math.max(TEXT_SIZE_RANGE.min, Math.round(size)));

/** What one press on + or − does to a size. */
export const steppedSize = (size: number, by: 1 | -1): number => withinSizes(size + by * (size >= 60 ? 4 : size >= 24 ? 2 : 1));

/** The change that puts a text into a box of the view; null when it is there already. */
export function boxChange({ place }: Pick<TextStyleNow, 'place'>, to: TextBox): Extract<TextChange, { kind: 'box' }> | null {
  const { view } = place;
  const isSame = (['x', 'y', 'width', 'height'] as const).every((side) => Math.abs(view[side] - to[side]) < 1e-4);
  return isSame ? null : { kind: 'box', from: place.local, to: localBox(place, to) };
}

const PROBE = { id: 'probe', at: '2000-01-01T00:00:00.000Z' };

/** The project with one more change on a text. */
const tried = (project: Project, text: EditableText, change: TextChange): Project =>
  withTextSteps(project, null, [{ ...PROBE, elementId: text.element.id, frameId: text.frameId, change: changeOf(text, change) }]).project;

/** What an edit of a text reaches, told before it is made. */
export interface EditReach {
  /** Other key frames that change with it, in story order. */
  otherFrames: string[];
  /** The copies of a template that change with it, itself included; 1: it is no copy. */
  copies: number;
  /** Its words are its own, only the look and the place are shared. */
  hasOwnWords: boolean;
}

/** What a change of this copy alone reaches: the other key frames that show it. */
export const ownReach = (project: Project, { element, frameId }: EditableText): EditReach => ({
  otherFrames: textReach(project, element.id, true).frameIds.filter((id) => id !== frameId),
  copies: 1,
  hasOwnWords: true,
});

/** The copies of the same template part, this one left out, that have a change of their own. */
export function differingCopies(project: Project, steps: readonly TextStep[], { element, part }: EditableText): number {
  const own = new Set(steps.filter((step) => step.isOwn && isStepOn(part, step)).map(({ elementId }) => elementId));
  return textFamily(project.story.elements, element).filter(({ id }) => id !== element.id && own.has(id)).length;
}

/** The steps without the changes made on this copy alone, so that it is as the others are. */
export const withoutOwnSteps = (steps: readonly TextStep[], text: Pick<EditableText, 'element' | 'part'>): TextStep[] => steps.filter((step) => !isOwnStep(step, text));

export function editReach(project: Project, answer: string | null, text: EditableText): EditReach {
  const { element, frameId, words, style } = text;
  const copies = textFamily(project.story.elements, element).length;
  const [first] = words;
  const probe: TextStep | null = first && copies > 1 ? { ...PROBE, elementId: element.id, frameId, change: { kind: 'words', field: first.field, from: first.value, to: typeof first.value === 'number' ? first.value + 1 : `${first.value}·` } } : null;
  const hasOwnWords = probe !== null && !wordsAreShared(project, withTextSteps(project, answer === null ? null : parseAnswer(answer), [probe]).project, element.id);
  // Without a style only the words change, and they change where they are written.
  const reach = textReach(project, element.id, hasOwnWords && style === null);
  return { otherFrames: reach.frameIds.filter((id) => id !== frameId), copies: reach.copies, hasOwnWords };
}

export interface FitFix {
  label: string;
  change: TextChange;
}

/** The room a text can be widened into: its panel or the view, with the margin it has on its near side. */
const EDGE_MARGIN = 0.03;
const WIDEN_STEPS = 24;
const SHRINK_STEP = 0.95;
const LEAST_SHRINK = 0.5;
/** Words wider than this share of their box are too wide. */
const WIDE_FROM = 1.02;

/** Whether all words show in the box; of a number with a label, those of the text itself. */
function showsAll(measuring: Measuring, project: Project, text: EditableText): boolean {
  const { style, element, part } = text;
  if (style === null) return true;
  if (part === undefined) return textFits(measuring, element, style.place.world);
  return wordPlaces(measuring, project, text).every(({ box }) => box.width <= style.place.view.width * WIDE_FROM);
}

const fitsAfter = (measuring: Measuring, project: Project, text: EditableText, change: TextChange): boolean => {
  const after = tried(project, text, change);
  const next = editableText(after, text.frameId, text.element.id, text.part);
  return next?.style ? showsAll(measuring, after, next) : false;
};

/** A box as wide as `width` that grows away from the side the letters start at. */
function widerBox(view: TextBox, width: number, align: TextAlign | null, room: TextBox): TextBox {
  const grown = width - view.width;
  const x = align === 'left' ? view.x : align === 'right' ? view.x - grown : view.x - grown / 2;
  return { ...view, width, x: Math.max(room.x, Math.min(x, room.x + room.width - width)) };
}

function widenFix(measuring: Measuring, project: Project, text: EditableText, style: TextStyleNow, room: TextBox): FitFix | null {
  const { view } = style.place;
  if (view.width >= room.width) return null;
  for (let step = 1; step <= WIDEN_STEPS; step += 1) {
    const width = view.width + ((room.width - view.width) * step) / WIDEN_STEPS;
    const change = boxChange(style, widerBox(view, width, style.align, room));
    if (change && fitsAfter(measuring, project, text, change)) return { label: 'Widen box', change };
  }
  return null;
}

/** A body can grow down as far as its room goes. */
function tallerFix(measuring: Measuring, text: EditableText, style: TextStyleNow, room: TextBox): FitFix | null {
  if (!style.isBody) return null;
  const { view, world } = style.place;
  const height = (bodyNeed(measuring, text.element, world.width) * view.height) / world.height + 1e-4;
  const change = view.y + height <= room.y + room.height ? boxChange(style, { ...view, height }) : null;
  return change && { label: 'Make box taller', change };
}

function shrinkFix(measuring: Measuring, project: Project, text: EditableText, { size }: TextStyleNow): FitFix | null {
  for (let share = SHRINK_STEP; share >= LEAST_SHRINK; share *= SHRINK_STEP) {
    const to = Math.floor(size * share);
    if (to < TEXT_SIZE_RANGE.min) return null;
    const change: TextChange = { kind: 'size', from: size, to };
    if (to < size && fitsAfter(measuring, project, text, change)) return { label: `Shrink text to ${to}`, change };
  }
  return null;
}

/** The room of a text in the view: its panel, else the whole view, inside a small margin. */
export function roomOf(project: Project, { element, frameId, style }: EditableText): TextBox {
  const panel = style?.place.isInPanel && element.parentId !== undefined ? textPlace(project, frameId, element.parentId)?.view : undefined;
  const outer = panel ?? { x: 0, y: 0, width: 1, height: 1 };
  const [x, y] = [outer.width * EDGE_MARGIN, outer.height * EDGE_MARGIN];
  return { x: outer.x + x, y: outer.y + y, width: outer.width - 2 * x, height: outer.height - 2 * y };
}

export interface TextFit {
  isCut: boolean;
  /** Too wide for its box, but not cut: a number or its label. */
  isWide?: true;
  /** Only those after which all words show. */
  fixes: FitFix[];
}

/** Whether all words of a text show, and what would make them show. */
export function textFit(measuring: Measuring, project: Project, text: EditableText): TextFit {
  const { element, style } = text;
  if (style === null || showsAll(measuring, project, text)) return { isCut: false, fixes: [] };
  const room = roomOf(project, text);
  const isOneLine = element.content.kind === 'text' && !style.isBody && (element.content.lines ?? 1) === 1;
  const wrap: TextChange = { kind: 'lines', to: 2 };
  const fixes = [
    widenFix(measuring, project, text, style, room),
    tallerFix(measuring, text, style, room),
    isOneLine && fitsAfter(measuring, project, text, wrap) ? { label: 'Wrap to two lines', change: wrap } : null,
    shrinkFix(measuring, project, text, style),
  ];
  const found = fixes.filter((fix) => fix !== null);
  return text.part === undefined ? { isCut: true, fixes: found } : { isCut: false, isWide: true, fixes: found };
}

const isKey = ({ kind }: { kind?: string }): boolean => kind !== 'interim';

/** The other key frames where the text or a copy of it is cut off since the author's edits. */
export function cutElsewhere(measuring: Measuring, original: Project, project: Project, { element, frameId }: EditableText): string[] {
  if (original === project) return [];
  const isCutIn = (story: Project, snapshotId: string): boolean =>
    textFamily(story.story.elements, elementOf(story, element.id) ?? element).some((one) => {
      const place = (snapshotId === frameId && one.id === element.id) || one.content.kind !== 'text' ? null : textPlace(story, snapshotId, one.id);
      return place !== null && !textFits(measuring, one, place.world);
    });
  return project.story.snapshots.filter((snapshot) => isKey(snapshot) && isCutIn(project, snapshot.id) && !isCutIn(original, snapshot.id)).map(({ id }) => id);
}

const overlapOf = (a: TextBox, b: TextBox): number =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
/** Boxes that share more than this part of the smaller one lie over each other. */
const OVER_FROM = 0.08;
const isOver = (a: TextBox, b: TextBox): boolean => overlapOf(a, b) > OVER_FROM * Math.min(a.width * a.height, b.width * b.height);

const SEEN_FROM = 0.05;

/** The texts beside this one in its panel, or outside panels, with their boxes in the view. */
export function textNeighbours(project: Project, { element, frameId }: Pick<EditableText, 'element' | 'frameId'>): { element: Element; view: TextBox }[] {
  const states = project.story.snapshots.find(({ id }) => id === frameId)?.states ?? {};
  return project.story.elements.flatMap((one) => {
    if (one.id === element.id || one.parentId !== element.parentId || wordsOf(one).length === 0 || (states[one.id]?.opacity ?? 0) <= SEEN_FROM) return [];
    const view = textPlace(project, frameId, one.id)?.view;
    return view ? [{ element: one, view }] : [];
  });
}

/** What the edits did to the picture around a text, in words; none for what the version had already. */
export function placeWarnings(measuring: Measuring, original: Project, project: Project, text: EditableText): string[] {
  const { frameId, element: { id } } = text;
  const now = pairBox(measuring, project, frameId, id) ?? text.style?.place.view;
  const before = pairBox(measuring, original, frameId, id) ?? textPlace(original, frameId, id)?.view;
  if (!now || !before || original === project) return [];
  const was = new Map(textNeighbours(original, text).map(({ element, view }) => [element.id, isOver(before, view)]));
  const over = textNeighbours(project, text).filter(({ element, view }) => isOver(now, view) && was.get(element.id) !== true);
  const isOut = (box: TextBox): boolean => box.x < -0.002 || box.y < -0.002 || box.x + box.width > 1.002 || box.y + box.height > 1.002;
  return [
    ...over.slice(0, 2).map(({ element }) => `It lies over ${quoted(String(wordsOf(element)[0]?.value ?? ''))}.`),
    ...(isOut(now) && !isOut(before) ? ['Part of its box is outside the frame.'] : []),
  ];
}

const QUOTE_LIMIT = 28;
/** Words in quotation marks, cut to a few. */
export const quoted = (words: string): string => `"${words.length > QUOTE_LIMIT ? `${words.slice(0, QUOTE_LIMIT - 1).trimEnd()}…` : words}"`;

/** The steps without those that changed this text, its copies' shared words included. What another copy has of its own stays, as does the other text of a number with a label. */
export function withoutTextSteps(original: { project: Project; answer: string | null }, steps: readonly TextStep[], { element: { id }, part }: Pick<EditableText, 'element' | 'part'>): TextStep[] {
  const element = elementOf(original.project, id);
  if (!element) return [...steps];
  const family = new Set(textFamily(original.project.story.elements, element).map((one) => one.id));
  const isOn = (step: TextStep): boolean => isStepOn(part, step);
  const rest = steps.filter((step) => !(isOn(step) && (step.elementId === id || (family.has(step.elementId) && step.change.kind !== 'words' && !step.isOwn))));
  const answer = original.answer === null ? null : parseAnswer(original.answer);
  const contentWords = (one: Element | undefined): string => JSON.stringify(part === undefined || !one ? one?.content : wordsOf(one).filter(({ field }) => partOfField(field) === part));
  const wordsNow = (list: readonly TextStep[]): string => contentWords(elementOf(withTextSteps(original.project, answer, list).project, id));
  const words = contentWords(element);
  if (wordsNow(rest) === words) return rest;
  // Words written on a copy that shares them.
  const sharing = new Set([...family].filter((one) => wordsNow(rest.filter((step) => step.elementId === one)) !== words));
  return rest.filter((step) => !(sharing.has(step.elementId) && isOn(step)));
}
