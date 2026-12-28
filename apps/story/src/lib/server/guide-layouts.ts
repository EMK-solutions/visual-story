import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { stagingBoxes, type Staging } from '@visual-flow/story-core';
import { frameOfShape, type StoryLayout } from '@/lib/story-format';
import type { StoryboardMode } from '@/lib/storyboard-doc';

/**
 * What the v3 guides say of the picture's size (RS P4, ADR-015). The guides (`mixed/v3/core.md`, `key-frames.md`)
 * carry slots where a sentence holds only for 1920 × 1080. A story without a layout gets the words that stood there
 * before the slots, byte for byte; a story with one gets words that are true for its pictures, and a section of its
 * own with advice for each layout it has (`mixed/v3/layouts/`).
 */

/** The texts of the layout slots of the v3 guides. */
export interface LayoutTexts {
  frame: string;
  camera: string;
  room: string;
  cameraShape: string;
  /** Only the storyboard guide states it as a least size; the icons on the panels of a layout are smaller than the plain one. */
  iconSize: string;
  layouts: string;
}

/** 16:9 without a speaker: the words the guides carried before the slots, byte for byte; `layouts` is ''. No line breaks: `core.md` may be checked out with CRLF. */
export const PLAIN_LAYOUT_TEXTS: LayoutTexts = {
  frame: 'The frame is **16:9, 1920 × 1080 units**. The world is larger than the frame and has no limits.',
  camera:
    'A snapshot may have a `camera` `{ "x", "y", "width", "height" }` in world units, with `height = width × 9 / 16`; without one it shows `0 0 1920 1080`. A camera 1920 wide shows things at full size; 960 wide shows them twice as large.',
  room: 'A rule of thumb at full size: the view less a margin of 80 on every side (1760 × 920 from 80, 80) is split by the grid, 40 between tracks; a title row is 110 high, so under it `main` runs from y 230 to 1000; a `row` spreads equal cells (four in that main: 410 wide each).',
  cameraShape: '16:9',
  iconSize: 'an icon at least 120 across',
  layouts: '',
};

interface Size {
  width: number;
  height: number;
}

/** How the engine splits a view at full size: the margin around the areas, the gap between them, the row of a title. */
const MARGIN = 80;
const GAP = 40;
const TITLE_ROW = 110;
/** A picture as wide as this has room for four cells in a row; a narrower one for three. */
const WIDE = 1920;

const WHOLE: Staging = { kind: 'content' };

/** The sizes of the pictures drawn in this story, each once, in the order they are first shown; `speaker` scenes draw none. A layout without scenes shows whole pictures. */
export function pictureSizes({ shape, scenes }: StoryLayout): Size[] {
  const frame = frameOfShape(shape);
  const stagings = scenes.length === 0 ? [WHOLE] : scenes.map(({ staging }) => staging);
  return stagings.reduce<Size[]>((sizes, staging) => {
    const { viewport } = stagingBoxes(staging, frame);
    if (viewport === null || sizes.some(({ width, height }) => width === viewport.width && height === viewport.height)) return sizes;
    return [...sizes, { width: viewport.width, height: viewport.height }];
  }, []);
}

/** `apps/story/mixed/v3/layouts`. */
export const LAYOUTS_DIR = path.resolve(process.cwd(), 'mixed', 'v3', 'layouts');

/** The advice a story may get: a file of `LAYOUTS_DIR` each; `over` of two, `changes` of three. */
export type LayoutPart = 'beside' | 'stacked' | 'vertical' | 'over' | 'changes';

const LAYOUT_PARTS: readonly LayoutPart[] = ['beside', 'stacked', 'vertical', 'over', 'changes'];

/** The kinds of the layouts of a story. One without scenes shows whole pictures. */
const layoutKinds = ({ scenes }: StoryLayout): ReadonlySet<Staging['kind']> => new Set(scenes.length === 0 ? [WHOLE.kind] : scenes.map(({ staging }) => staging.kind));

/** The parts of the section, in the order of the type; [] when none applies. */
export function layoutParts(layout: StoryLayout): LayoutPart[] {
  const kinds = layoutKinds(layout);
  const applies: Readonly<Record<LayoutPart, boolean>> = {
    beside: kinds.has('beside'),
    stacked: kinds.has('stacked'),
    vertical: layout.shape === '9:16' && kinds.has('content'),
    over: kinds.has('over'),
    changes: pictureSizes(layout).length > 1,
  };
  return LAYOUT_PARTS.filter((part) => applies[part]);
}

/** One file of `LAYOUTS_DIR`, with LF line ends, trimmed. */
const layoutFile = async (name: string): Promise<string> => (await readFile(path.join(LAYOUTS_DIR, `${name}.md`), 'utf8')).replace(/\r\n?/g, '\n').trim();

/**
 * The text of a part. `over`: its rules, and the numbers and the example of the shape. `changes`: its rules, the one of
 * the mode last, and the example of the shape, which goes to a whole picture: a story without one would copy a picture
 * that fills the speaker's corner.
 */
async function partText(part: LayoutPart, layout: StoryLayout, mode: StoryboardMode): Promise<string> {
  const shape = layout.shape === '16:9' ? '16x9' : '9x16';
  if (part === 'over') return (await Promise.all(['over', `over-${shape}`].map(layoutFile))).join('\n\n');
  if (part !== 'changes') return layoutFile(part);
  const rules = (await Promise.all(['changes', `changes-${mode}`].map(layoutFile))).join('\n');
  return layoutKinds(layout).has('content') ? `${rules}\n\n${await layoutFile(`changes-${shape}`)}` : rules;
}

/** The parts that say how to lay out a picture under a title; *Freestyle* has free pictures and gets `freestyle.md` in their place. */
const LAID_OUT: readonly LayoutPart[] = ['beside', 'stacked', 'vertical'];

/** The section *The layouts of this story*, an empty line at its end; '' when no part applies. */
async function layoutsSection(layout: StoryLayout, mode: StoryboardMode, isFreestyle: boolean): Promise<string> {
  const applying = layoutParts(layout);
  const parts = isFreestyle ? applying.filter((part) => !LAID_OUT.includes(part)) : applying;
  const free = parts.length < applying.length ? [await layoutFile('freestyle')] : [];
  if (applying.length === 0) return '';
  const texts = await Promise.all([layoutFile('intro'), ...free, ...parts.map((part) => partText(part, layout, mode))]);
  return `${['## The layouts of this story', ...texts].join('\n\n')}\n\n`;
}

/** The room under a title in a picture of this size, and its cells in a row. */
function roomWords({ width, height }: Size): string {
  const cells = width >= WIDE ? 4 : 3;
  const mainWidth = width - 2 * MARGIN;
  const mainHeight = height - 2 * MARGIN - TITLE_ROW - GAP;
  const cellWidth = Math.round((mainWidth - GAP * (cells - 1)) / cells);
  return `In a picture of ${width} × ${height} that main is ${mainWidth} × ${mainHeight}, and ${cells} cells in a row are ${cellWidth} wide each.`;
}

const ROOM = `A rule of thumb at full size: the view less a margin of ${MARGIN} on every side is split by the grid, ${GAP} between tracks; a title row is ${TITLE_ROW} high, so under it \`main\` starts at y ${MARGIN + TITLE_ROW + GAP}.`;

/** The slots of a story. Without a layout: `PLAIN_LAYOUT_TEXTS`, and no file is read. `isFreestyle`: the advice for free pictures. */
export async function readLayoutTexts(layout: StoryLayout | undefined, mode: StoryboardMode, isFreestyle = false): Promise<LayoutTexts> {
  if (layout === undefined) return PLAIN_LAYOUT_TEXTS;
  const { designWidth, designHeight } = frameOfShape(layout.shape);
  return {
    frame: `The output of this story is **${layout.shape}, ${designWidth} × ${designHeight} units**. **Each picture has its own size**, given per scene in the request under *Layouts*: beside, above or below a speaker it is smaller than the output, and you lay out only that picture. The world is larger than the picture and has no limits.`,
    camera:
      "A snapshot may have a `camera` `{ \"x\", \"y\", \"width\", \"height\" }` in world units, in the shape of its own picture; without one it shows the picture's size from `0 0`. A camera as wide as the picture shows things at full size; one half as wide shows them twice as large.",
    room: [ROOM, ...pictureSizes(layout).map(roomWords)].join(' '),
    cameraShape: "its picture's",
    iconSize: 'an icon 120 across (on a panel at least 96)',
    layouts: await layoutsSection(layout, mode, isFreestyle),
  };
}
