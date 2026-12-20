import { resolveWorldStates } from '../nesting';
import { keySnapshotGroups, storylineOutline } from '../outline';
import type { StoryboardSpec } from '../storyboard-spec';
import type { Element, ElementState, SlotContent, Snapshot, Project } from '../types';
import { elementTitle } from './element-parts';
import { textFont } from './children';
import { compileStoryboardSpec } from './from-spec';
import { lineEms } from './letters';
import { statHeight } from './stat-size';
import { drawnAlignOf, firstLine } from './icon-top-text';
import { nearLine } from './stop-card';

/**
 * The words a key snapshot draws, with their size and place. An element has one
 * content for the whole story, so what a later key snapshot asks for can change an
 * earlier picture that its spec and its cast say is the same.
 */

/** One text on the frame: its type size and where it starts or stands, as shares of the view. */
interface DrawnWord {
  text: string;
  type: number;
  lines: 1 | 2;
  x: number;
  y: number;
}

/** Closer than this, in size or as a share of the view, looks the same. */
const SAME_LOOK = 0.02;
const VISIBLE = 0.01;

const isSame = (a: DrawnWord, b: DrawnWord): boolean =>
  a.text === b.text && a.lines === b.lines && Math.abs(a.type - b.type) <= SAME_LOOK * Math.max(a.type, b.type) && Math.abs(a.x - b.x) <= SAME_LOOK && Math.abs(a.y - b.y) <= SAME_LOOK;

/** Whether both draw the same words, as large and in the same places. Of a spec that does not compile nothing is known, so nothing is said to differ. */
export const isDrawnSame = (a: readonly DrawnWord[] | undefined, b: readonly DrawnWord[] | undefined): boolean => a === undefined || b === undefined || (a.length === b.length && a.every((word) => b.some((other) => isSame(word, other))));

/** The words of every key snapshot. Empty when the spec does not compile. */
export function drawnWords(spec: StoryboardSpec): DrawnWord[][] {
  const result = compileStoryboardSpec(spec);
  if (!result.ok) return [];
  const { project } = result;
  const keys = storylineOutline(project).scenes.flatMap((scene) => keySnapshotGroups(scene)).map(({ key }) => project.story.snapshots.find(({ id }) => id === key.snapshotId));
  return keys.map((still) => (still ? wordsOf(project, still) : []));
}

function wordsOf({ story: { elements }, frame }: Project, { states, camera }: Snapshot): DrawnWord[] {
  const view = camera ?? { x: 0, y: 0, width: frame.designWidth, height: frame.designHeight };
  const world = resolveWorldStates(elements, states);
  return elements.flatMap((element): DrawnWord[] => {
    const box = world[element.id];
    const font = box && box.opacity > VISIBLE ? fontOf(element.content, box) : undefined;
    if (!box || font === undefined) return [];
    const middle = nearLine(elements, element, box, font) ?? firstLine(elements, element, world, font) ?? box.y + box.height / 2;
    const [x, y] = [(startOf(elements, element, world) - view.x) / view.width, (middle - view.y) / view.height];
    return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? [{ text: elementTitle(elements, element), type: font / view.height, lines: linesOf(element.content, font, box), x, y }] : [];
  });
}

/** The type size of its words, or what it goes by. Undefined without words. */
function fontOf(content: SlotContent, { height }: ElementState): number | undefined {
  if (content.kind === 'text') return textFont(height, content.lines, content.lineHeight);
  if (content.kind === 'chip') return height;
  // The number and its caption keep their shares of the box.
  return content.kind === 'stat' ? height / statHeight(content) : undefined;
}

/** A text that may take two lines has one where that fits. */
const linesOf = (content: SlotContent, font: number, { width }: ElementState): 1 | 2 => (content.kind === 'text' && content.lines === 2 && lineEms(content.text) * font > width ? 2 : 1);

/** A label of a card that starts at the left is where it starts, also in a wider card; other words are where their middle is. */
function startOf(elements: readonly Element[], element: Element, world: Readonly<Record<string, ElementState>>): number {
  const { x, width } = world[element.id] as ElementState;
  return element.content.kind === 'text' && element.content.style !== undefined && drawnAlignOf(elements, element, world) === 'left' ? x : x + width / 2;
}
