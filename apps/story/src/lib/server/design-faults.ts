import { kindSpec, resolveWorldStates, textWidth, type Element, type ElementState, type Project, type Snapshot } from '@visual-flow/story-core';

/**
 * Picture checks that the author's G1 marks asked for (C3 to C5, C7), as faults a model gets back:
 * text and icons too small on screen, a large empty part of the frame, a card that changes its
 * shape between neighbouring pictures, and more new words on screen than can be read.
 * All sizes are as seen, through the snapshot's camera, in design pixels of the 1920 × 1080 frame.
 */
export const DESIGN_LIMITS = {
  /** Smallest box of a text as seen; its letters are about half of it. */
  textHeight: 80,
  /** Smallest icon as seen. */
  iconSize: 96,
  /** Smallest letters of a text inside a drawing as seen (its font size). */
  drawingFont: 36,
  /** Smallest number card as seen. */
  statHeight: 180,
  /** The seen things together should cover at least this share of the frame (their bounding box). A single card in the middle covers about 17%. */
  coverage: 0.12,
  /** This many seen icons of one kind (`unit-1`, `unit-2`, …) are units of an amount, and may be small. */
  units: 6,
  /** An empty band at one edge larger than this share of the frame, while the other edge is used. */
  emptyBand: 0.24,
  /** A card's width to height may change by this factor between neighbouring key pictures. */
  shapeChange: 1.3,
  /** New words on screen in one picture, beyond those a viewer reads while it is spoken. */
  newWords: 14,
} as const;

interface Seen {
  element: Element;
  /** The box as seen on the frame. */
  box: { x: number; y: number; width: number; height: number };
}

const SEEN_OPACITY = 0.5;

/** The seen elements of a snapshot with their boxes on the frame. Strokes have no box. */
export function seenElements(project: Project, snapshot: Snapshot): Seen[] {
  const { frame, story } = project;
  const camera = snapshot.camera ?? { x: 0, y: 0, width: frame.designWidth, height: frame.designHeight };
  const scale = frame.designWidth / camera.width;
  const world: Record<string, ElementState> = resolveWorldStates(story.elements, snapshot.states);
  return story.elements.flatMap((element) => {
    const state = world[element.id];
    if (!state || state.opacity < SEEN_OPACITY || kindSpec(element.content.kind).isStroke) return [];
    return [{ element, box: { x: (state.x - camera.x) * scale, y: (state.y - camera.y) * scale, width: state.width * scale, height: state.height * scale } }];
  });
}

/** The words an element shows. */
export function shownWords(element: Element): string[] {
  const { content } = element;
  const text =
    content.kind === 'text' || content.kind === 'chip'
      ? content.text
      : content.kind === 'stat'
        ? content.label
        : content.kind === 'shape'
          ? (content.label ?? '')
          : content.kind === 'drawing'
            ? drawingWords(content.parts)
            : '';
  return text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
}

function drawingWords(parts: ReadonlyArray<{ text?: string; children?: ReadonlyArray<{ text?: string }> }>): string {
  return parts.map((part) => [part.text ?? '', drawingWords(part.children ?? [])].join(' ')).join(' ');
}

/** Font sizes of the words in a drawing; a text without one is drawn at 16. */
function drawingFonts(parts: ReadonlyArray<{ tag: string; attrs?: { fontSize?: number }; children?: ReadonlyArray<unknown> }>): number[] {
  return parts.flatMap((part) => [...(part.tag === 'text' ? [part.attrs?.fontSize ?? 16] : []), ...drawingFonts((part.children ?? []) as typeof parts)]);
}

const isBackdrop = ({ element, box }: Seen, frameArea: number): boolean => {
  const kind = element.content.kind;
  return (kind === 'plate' || kind === 'lane' || kind === 'shape' || kind === 'map') && box.width * box.height > frameArea * 0.5;
};

/** An id without its numbers, so `parcel-12` and `parcel-45` are one kind. */
const kindOf = (id: string): string => id.replace(/[-_ ]?\d+/g, '') || id;

/** How much wider than its box the estimate may make a line before the player cuts it: the estimate is generous (labels needing 1.24 × showed whole, 1.31 × were cut). */
const CUT_SLACK = 1.28;

function sizeFaults(name: string, seen: Seen[]): string[] {
  const kinds = new Map<string, number>();
  for (const { element } of seen) kinds.set(kindOf(element.id), (kinds.get(kindOf(element.id)) ?? 0) + 1);
  const isUnit = (element: Element): boolean => element.content.kind === 'icon' && (kinds.get(kindOf(element.id)) ?? 0) >= DESIGN_LIMITS.units;
  const small = { text: [] as Array<[string, number]>, icon: [] as Array<[string, number]>, cardIcon: [] as Array<[string, number]>, cut: [] as Array<[string, number]>, stat: [] as Array<[string, number]> };
  for (const { element, box } of seen) {
    if (isUnit(element)) continue;
    const kind = element.content.kind;
    if (kind === 'text' && element.parentId === undefined && box.height < DESIGN_LIMITS.textHeight) small.text.push([element.id, box.height]);
    if (kind === 'icon' && Math.min(box.width, box.height) < DESIGN_LIMITS.iconSize) {
      const size = Math.min(box.width, box.height);
      // A plain icon on a panel or card is a mark beside its words (a bullet, a tick), not a picture.
      const isMark = element.parentId !== undefined && element.content.kind === 'icon' && element.content.shape === 'plain';
      if (element.parentId === undefined) small.icon.push([element.id, size]);
      else if (!isMark) small.cardIcon.push([element.parentId, size]);
    }
    if (element.content.kind === 'text' && element.content.lines !== 2 && element.content.style !== 'body') {
      const needed = textWidth(element.content.text, box.height);
      if (needed > box.width * CUT_SLACK) small.cut.push([element.id, needed]);
    }
    if (kind === 'stat' && box.height < DESIGN_LIMITS.statHeight) small.stat.push([element.id, box.height]);
    if (element.content.kind === 'drawing') {
      const fit = Math.min(box.width / element.content.width, box.height / element.content.height);
      const smallest = Math.min(...drawingFonts(element.content.parts));
      if (Number.isFinite(smallest) && smallest * fit < DESIGN_LIMITS.drawingFont) small.text.push([`${element.id}: its words`, smallest * fit * 2]);
    }
  }
  const list = (items: Array<[string, number]>): string => items.map(([id, size]) => `"${id}" (${Math.round(size)})`).join(', ');
  return [
    ...(small.text.length ? [`${name}: text too small to read: ${list(small.text)}. A text box must be at least ${DESIGN_LIMITS.textHeight} high as seen, camera included; its letters are about half of it.`] : []),
    ...(small.icon.length ? [`${name}: icons too small: ${list(small.icon)}. Make each at least ${DESIGN_LIMITS.iconSize} across as seen.`] : []),
    ...(small.cardIcon.length ? [`${name}: panels or cards too small for their icons: ${list(small.cardIcon)} (the icon's size as seen). Their icon grows with them: make each larger, or the area that arranges it, so its icon is at least ${DESIGN_LIMITS.iconSize} across.`] : []),
    ...(small.cut.length ? [`${name}: text cut off with "…": ${list(small.cut)} (the width it needs at its height). Make its box that wide, lower its box, or say it in fewer words.`] : []),
    ...(small.stat.length ? [`${name}: numbers too small: ${list(small.stat)}. Make each at least ${DESIGN_LIMITS.statHeight} high as seen.`] : []),
  ];
}

function spaceFaults(name: string, seen: Seen[], width: number, height: number): string[] {
  const content = seen.filter((item) => !isBackdrop(item, width * height));
  if (content.length === 0) return [];
  const left = Math.max(0, Math.min(...content.map(({ box }) => box.x)));
  const top = Math.max(0, Math.min(...content.map(({ box }) => box.y)));
  const right = Math.min(width, Math.max(...content.map(({ box }) => box.x + box.width)));
  const bottom = Math.min(height, Math.max(...content.map(({ box }) => box.y + box.height)));
  const faults: string[] = [];
  const coverage = (Math.max(0, right - left) * Math.max(0, bottom - top)) / (width * height);
  if (coverage < DESIGN_LIMITS.coverage) faults.push(`${name}: what is seen covers only ${Math.round(coverage * 100)}% of the frame. Unless the emptiness is the point, make the leading thing larger or bring the camera closer.`);
  const below = (height - bottom) / height;
  const above = top / height;
  if (below > DESIGN_LIMITS.emptyBand && below > above * 2) faults.push(`${name}: the bottom ${Math.round(below * 100)}% of the frame is empty. Move things down or make them larger.`);
  if (above > DESIGN_LIMITS.emptyBand && above > below * 2) faults.push(`${name}: the top ${Math.round(above * 100)}% of the frame is empty.`);
  return faults;
}

function shapeFaults(name: string, before: Seen[], now: Seen[]): string[] {
  const earlier = new Map(before.map((item) => [item.element.id, item.box]));
  return now.flatMap(({ element, box }) => {
    const was = earlier.get(element.id);
    if (!was || !kindSpec(element.content.kind).isCard || was.height <= 0 || box.height <= 0) return [];
    const change = box.width / box.height / (was.width / was.height);
    if (change <= DESIGN_LIMITS.shapeChange && change >= 1 / DESIGN_LIMITS.shapeChange) return [];
    return [`${name}: the card "${element.id}" changes its shape from the picture before (width to height ${(was.width / was.height).toFixed(2)} → ${(box.width / box.height).toFixed(2)}). Keep the shape of a panel or card between neighbouring pictures: what lies on it would be stretched. To show more of it, make it larger in the same shape, or bring in a second, larger panel.`];
  });
}

/**
 * Words that are new in a picture: on an element not seen in the picture just before (an in-between
 * step of a build counts as a picture), unless the same words were seen there, as when a new scene
 * brings back the board of the one before.
 */
function wordFaults(name: string, before: Seen[], now: Seen[]): string[] {
  const shown = new Set(before.map(({ element }) => element.id));
  const read = new Set(before.map(({ element }) => shownWords(element).join(' ')).filter((words) => words !== ''));
  const fresh = now.filter(({ element }) => !shown.has(element.id) && !read.has(shownWords(element).join(' '))).flatMap(({ element }) => shownWords(element));
  return fresh.length > DESIGN_LIMITS.newWords ? [`${name}: ${fresh.length} new words appear at once; a viewer can't read that many while listening. Show fewer words, or bring them in one by one with their line.`] : [];
}

/** The design faults of the key pictures, in story order of the snapshots. */
export function designFaults(project: Project): string[] {
  const { frame } = project;
  let before: Seen[] = [];
  let lastKey: Seen[] = [];
  // Every picture counts for the words (the steps of a build bring them in one by one); the rest is judged on key pictures.
  return project.story.snapshots.flatMap((snapshot) => {
    const name = `Picture "${snapshot.title || snapshot.id}"`;
    const seen = seenElements(project, snapshot);
    const words = wordFaults(name, before, seen);
    before = seen;
    if ((snapshot.kind ?? 'key') !== 'key') return words;
    const faults = [...sizeFaults(name, seen), ...spaceFaults(name, seen, frame.designWidth, frame.designHeight), ...shapeFaults(name, lastKey, seen), ...words];
    lastKey = seen;
    return faults;
  });
}
