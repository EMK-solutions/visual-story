import type { Element, ElementFrameState, LetterLook, Project, Snapshot, ToneRole } from '@visual-flow/story-core';
import { inLook, mixCss } from './paper-look';
import { toneColor, wordColor, wordColorOnPaper } from './theme';

/** What is drawn now: how visible each element is, and the stills it is drawn from (two during a move). */
export interface Drawn {
  elements: readonly { elementId: string; opacity: number }[];
  stills: readonly Snapshot[];
}

/** A card or a list drawn without its fill: only its parts show. */
export function isSurfaceless({ content, look }: Element): boolean {
  return look?.surface === 'none' || ((content.kind === 'card' || content.kind === 'list') && content.surface === 'none');
}

/**
 * Dark text is written for a light card. Once its card has faded (the text left
 * it, or the card is leaving), the text sits on the stage and takes the ink of the stage.
 */
export function onPaper(project: Project, drawn: Drawn, element: Element): boolean {
  if (element.parentId == null) return true;
  const parent = parentOf(project, element);
  if (!parent || parent.content.kind === 'group') return true;
  // The label of a region or a marker lies on a map, which has the look of the stage.
  if (parent.content.kind === 'map-region' || parent.content.kind === 'map') return false;
  if (isSurfaceless(parent)) return false;
  const box = drawn.elements.find((item) => item.elementId === parent.id);
  return (box?.opacity ?? 0) >= 0.5;
}

/** Tones that mean something. The others are backgrounds and plain ink. */
const TELLING_TONES: ReadonlySet<string> = new Set(['primary', 'accent', 'positive', 'warning', 'negative']);

/** The colour of words that carry a tone: their own, or that of the card they have left. Words in a card, also a faded one, keep its ink. */
export function labelColor(project: Project, drawn: Drawn, element: Element): string | undefined {
  const parent = parentOf(project, element);
  if (parent && parent.content.kind !== 'group' && onPaper(project, drawn, element)) return undefined;
  const hasLeft = drawn.stills.some(({ states }) => states[element.id]?.detached === true);
  const tone = element.tone ?? (parent?.content.kind === 'card' && hasLeft ? parent.tone : undefined);
  return tone && TELLING_TONES.has(tone) ? wordColor(project, toneColor(project, tone)) : undefined;
}

/** The colour the author chose by hand for a text (TE), also on the light paper of a card, where it is made darker to be read. */
export function handColor(project: Project, drawn: Drawn, element: Element, tone: ToneRole | undefined = element.look?.text?.tone): string | undefined {
  if (tone === undefined) return undefined;
  const parent = parentOf(project, element);
  const hasOwnPaper = element.content.kind === 'stat' && !isSurfaceless(element);
  const isOnCard = hasOwnPaper || (parent !== undefined && parent.content.kind !== 'group' && onPaper(project, drawn, element));
  return isOnCard ? wordColorOnPaper(toneColor(project, tone)) : wordColor(project, toneColor(project, tone));
}

/** How the letters of a stat's number or label were changed by hand, with their colour. */
export interface HandLetters {
  weight?: LetterLook['weight'];
  italic?: boolean;
  /** Their size as a share of what the box gives. */
  scale?: number;
  color?: string;
}

/** What the author changed on the number and on the label of a stat (TE); undefined: nothing. */
export function handStat(project: Project, drawn: Drawn, element: Element): { number?: HandLetters; label?: HandLetters } | undefined {
  const { text, label } = element.look ?? {};
  if (element.content.kind !== 'stat' || (!text && !label)) return undefined;
  const lettersOf = (look: LetterLook | undefined): HandLetters | undefined => look && { weight: look.weight, italic: look.italic, scale: look.scale, color: look.tone && handColor(project, drawn, element, look.tone) };
  return { number: lettersOf(text), label: lettersOf(label) };
}

/**
 * `labelColor` in the look a still picks (TT P5): the words take the tone of the frame's look; during a move between looks the
 * colours of both ends are mixed (`mixCss`), or, when one end has none, the words switch half-way.
 */
export function labelColorAt(project: Project, drawn: Drawn, element: Element, frame: Pick<ElementFrameState, 'look' | 'lookMove'>): string | undefined {
  const to = labelColor(project, drawn, inLook(element, frame.look));
  if (!frame.lookMove) return to;
  const from = labelColor(project, drawn, inLook(element, frame.lookMove.from));
  if (from !== undefined && to !== undefined) return mixCss(from, to, frame.lookMove.share);
  return frame.lookMove.share < 0.5 ? from : to;
}

const parentOf = (project: Project, { parentId }: Element): Element | undefined => (parentId == null ? undefined : project.story.elements.find((item) => item.id === parentId));
