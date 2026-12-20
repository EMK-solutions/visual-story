import { ESTIMATE_MEASURING, measureStyle, type Measuring } from '../measure';
import { textFont } from '../text-styles';
import type { Box } from '../verbs/arrange';
import { CHIP_FONT_SIZE } from '../verbs/card-marks';
import { cells, readArrange } from './arrange';
import { readPanelSizing, type PanelSizing } from './panel-size';
import { PANEL_TYPES, readPanelType, type PanelType } from './panel-types';

/**
 * Panels of a free scene: a piece of paper the model fills with any elements. A panel element
 * (`{ "kind": "panel", "width", "height", "paper", "preset"?, "children"?, "arrange"? }`) becomes a
 * `plate` (light paper) or a `group` (dark paper, or none) with attached children, each placed in the
 * panel's own units (`0 0 width height`) and stored as fractions of the panel's box, so the panel
 * moves, grows and fades as one. A preset adds ready-made children (an item, a figure, a person, a
 * plan, a status); the model may add its own beside them. Panels may hold panels.
 */

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const text = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() !== '' ? value : undefined);
const positive = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined);

export const PANEL_PAPERS = ['light', 'dark', 'none'] as const;
export type PanelPaper = (typeof PANEL_PAPERS)[number];
export const PANEL_PRESETS = ['item', 'figure', 'person', 'plan', 'status'] as const;
type Preset = (typeof PANEL_PRESETS)[number];
/** Older names of presets, still read. */
const PRESET_ALIASES: Readonly<Record<string, Preset>> = { stat: 'figure' };

/** Size of a panel's units when the model gives none. */
const PRESET_SIZE: Record<Preset | 'none', { width: number; height: number }> = {
  none: { width: 600, height: 400 },
  item: { width: 640, height: 200 },
  figure: { width: 440, height: 280 },
  person: { width: 360, height: 420 },
  plan: { width: 520, height: 720 },
  status: { width: 640, height: 260 },
};

export interface Panels {
  /** Elements as the engine knows them: panels turned into a plate or group, children with `parentId`. */
  elements: Json[];
  /** Each panel child's box as fractions of its panel. */
  places: Map<string, Box>;
  /** Each panel's units, for its proportions when it is arranged. */
  sizes: Map<string, { width: number; height: number }>;
  /** Each panel's type (TM P8, D2): written, else `generic` where none is required. */
  types: Map<string, PanelType>;
  /** Each panel's `sizing`, where it writes one (D3). */
  sizings: Map<string, PanelSizing>;
  faults: string[];
}

interface Child {
  element: Json;
  box: Box | undefined;
}

/** Room of a preset chip beside its words, panel units (the estimate's `60` in `60 + n × 26`). */
const CHIP_SIDE = 60;
/** The box of one line of a title drawn at the chip's 26 px (`textFont(50) = 26`): a preset chip has no `sizedBy`, so `ChipFace` draws it at a fixed size. */
const CHIP_LINE_BOX = CHIP_FONT_SIZE / textFont(1);

/** A preset chip's width (TM P6.7): `CHIP_SIDE` + its words at 26 px; under the estimate `60 + text.length × perLetter` exactly (rule `{ fixed }`). */
function presetChipWidth(text: string, perLetter: number, measuring: Measuring): number {
  return CHIP_SIDE + measuring.measurer.lineWidth(text, measureStyle('title', measuring.font, { box: CHIP_LINE_BOX }, { fixed: text.length * perLetter }));
}

/**
 * Every panel of a scene's elements expanded; other elements pass as they are. `measuring`: what the chips of presets are
 * measured with (omitted: the estimate). `requireTypes` (spec v3): a panel without a `type` is a fault; otherwise it is `generic`.
 */
export function expandPanels(written: readonly Json[], measuring: Measuring = ESTIMATE_MEASURING, requireTypes = false): Panels {
  const out: Panels = { elements: [], places: new Map(), sizes: new Map(), types: new Map(), sizings: new Map(), faults: [] };
  const context: PanelContext = { out, measuring, requireTypes };
  for (const element of written) addElement(element, undefined, context);
  return out;
}

interface PanelContext {
  out: Panels;
  measuring: Measuring;
  requireTypes: boolean;
}

/** A panel's type and `sizing`, read into `out` (D2, D3). */
function readTypeAndSizing(id: string, content: Json, { out, requireTypes }: PanelContext): PanelType {
  const type = readPanelType(content.type, id, requireTypes);
  const sizing = readPanelSizing(content.sizing, id);
  out.faults.push(...type.faults, ...sizing.faults);
  out.types.set(id, type.type);
  if (sizing.sizing) out.sizings.set(id, sizing.sizing);
  return type.type;
}

/**
 * A `width` or `height` written that is not a positive number (TM P8.fix B3, P8.fix2): they are the panel's units; growing
 * is `sizing`'s. Only in spec v3 (`requireTypes`), whose guide teaches `sizing`; mixed mode reads such a value as the
 * preset's size, as it did before P8, so its answers do not newly fail.
 */
function unitFaults(id: string, content: Json, requireTypes: boolean): string[] {
  if (!requireTypes) return [];
  return (['width', 'height'] as const).flatMap((axis) =>
    content[axis] !== undefined && positive(content[axis]) === undefined ? [`Panel "${id}": "${axis}" is its units, a positive number; to let it grow write "sizing": { "${axis}": "hug" }.`] : [],
  );
}

function addElement(element: Json, parent: { id: string; paper: PanelPaper } | undefined, context: PanelContext): void {
  const { out, measuring } = context;
  const content = isRecord(element.content) ? element.content : {};
  const sized = sizedChip(asFigure(element, content), content);
  const fitted = parent ? onPaper(sized, isRecord(sized.content) ? sized.content : content, parent.paper) : sized;
  if (content.kind !== 'panel') {
    out.elements.push(parent ? { ...fitted, parentId: parent.id } : fitted);
    return;
  }
  const id = String(element.id);
  const preset = PANEL_PRESETS.find((name) => name === content.preset) ?? (typeof content.preset === 'string' ? PRESET_ALIASES[content.preset] : undefined);
  if (content.preset !== undefined && !preset) out.faults.push(`Panel "${id}": unknown preset "${String(content.preset)}"; the presets are ${PANEL_PRESETS.join(', ')}.`);
  const size = { width: positive(content.width) ?? PRESET_SIZE[preset ?? 'none'].width, height: positive(content.height) ?? PRESET_SIZE[preset ?? 'none'].height };
  out.faults.push(...unitFaults(id, content, context.requireTypes));
  out.sizes.set(id, size);
  const type = readTypeAndSizing(id, content, context);
  const paper = PANEL_PAPERS.find((name) => name === content.paper) ?? PANEL_TYPES[type].paper;
  const { children: _children, arrange: _arrange, ...own } = element;
  const look = paper === 'none' ? { ...(isRecord(element.look) ? element.look : {}), surface: 'none' } : element.look;
  out.elements.push({ ...own, ...(parent ? { parentId: parent.id } : {}), content: paper === 'light' ? { kind: 'plate' } : { kind: 'group' }, ...(look ? { look } : {}) });
  const children: Child[] = [
    ...(preset ? presetChildren(id, preset, content, size, element.tone, measuring).map((child) => withPanelLink(child, id, element.template)) : []),
    ...list(content.children).map((child) => ({ element: child, box: areaOf(child.box) })),
  ];
  const arranged = innerArrange(id, content.arrange, children, out);
  for (const child of children) {
    const childId = String(child.element.id);
    const box = arranged.get(childId) ?? child.box;
    if (!box) {
      out.faults.push(`Panel "${id}": its child "${childId}" has no "box" and is not in its "arrange".`);
      continue;
    }
    out.places.set(childId, { x: box.x / size.width, y: box.y / size.height, width: box.width / size.width, height: box.height / size.height });
    const { box: _box, ...plain } = child.element;
    addElement(plain, { id, paper }, context);
  }
}

/**
 * A preset's child of a panel made from a template inherits the panel's link (rule 3 of the link, TT P3): `part` is its id
 * with the copy's id and `--` taken off, so `<part of the panel>--<preset part>`, or the preset part on the copy itself.
 */
function withPanelLink(child: Child, panelId: string, link: unknown): Child {
  if (!isRecord(link) || typeof link.id !== 'string' || (link.part !== undefined && typeof link.part !== 'string')) return child;
  const childId = String(child.element.id);
  const presetPart = childId.startsWith(`${panelId}--`) ? childId.slice(panelId.length + 2) : childId;
  const part = typeof link.part === 'string' ? `${link.part}--${presetPart}` : presetPart;
  return { ...child, element: { ...child.element, template: { id: link.id, part } } };
}

/**
 * A figure of a free scene is the engine's `stat` (a number with its label) that follows its box:
 * `{ "kind": "figure", "value", "label", … }`. A `stat` written as such is read the same way.
 */
function asFigure(element: Json, content: Json): Json {
  if (content.kind !== 'figure' && content.kind !== 'stat') return element;
  return { ...element, content: { ...content, kind: 'stat', ...(content.sizedBy === undefined ? { sizedBy: 'box' } : {}) } };
}

/** A chip of a free scene follows its box: its words and icon grow with the box the model gives it (a fixed size left the icon tiny). */
function sizedChip(element: Json, content: Json): Json {
  return content.kind === 'chip' && content.sizedBy === undefined ? { ...element, content: { ...content, sizedBy: 'box' } } : element;
}

/** Words on light paper are dark, and a number on a panel needs no paper of its own, unless the model said otherwise. */
function onPaper(element: Json, content: Json, paper: PanelPaper): Json {
  if (content.kind === 'text' && paper === 'light' && content.tone === undefined) return { ...element, content: { ...content, tone: 'dark' } };
  if (content.kind === 'stat' && !isRecord(element.look)) return { ...element, look: { surface: 'none' } };
  return element;
}

function areaOf(value: unknown): Box | undefined {
  if (!isRecord(value)) return undefined;
  const { x, y, width, height } = value;
  return typeof x === 'number' && typeof y === 'number' && positive(width) !== undefined && positive(height) !== undefined ? { x, y, width: width as number, height: height as number } : undefined;
}

/** Boxes of the children a panel's own `arrange` places, in its units. */
function innerArrange(id: string, value: unknown, children: readonly Child[], out: Panels): Map<string, Box> {
  const boxes = new Map<string, Box>();
  if (value === undefined) return boxes;
  const known = new Set(children.map((child) => String(child.element.id)));
  const { specs, faults } = readArrange(value, `Panel "${id}"`, known);
  out.faults.push(...faults);
  for (const spec of specs) cells(spec, spec.ids.length).forEach((cell, index) => boxes.set(spec.ids[index] ?? '', cell));
  return boxes;
}

const textChild = (id: string, words: string, style: 'title' | 'caption', box: Box, align: 'left' | 'center' = 'left'): Child => ({ element: { id, content: { kind: 'text', text: words, style, align } }, box });

/** The ready-made children of a preset, laid out in the panel's units. */
function presetChildren(id: string, preset: Preset, content: Json, size: { width: number; height: number }, tone: unknown, measuring: Measuring): Child[] {
  const { width: w, height: h } = size;
  const pad = Math.min(w, h) * 0.1;
  const title = text(content.title) ?? text(content.name) ?? '';
  if (preset === 'item') return itemChildren(id, content, size, pad, title);
  if (preset === 'figure') {
    const value = typeof content.value === 'number' ? content.value : 0;
    const stat = { kind: 'stat', value, label: text(content.label) ?? '', ...pick(content, ['prefix', 'suffix', 'decimals']), sizedBy: 'box' };
    return [{ element: { id: `${id}--figure`, ...(tone ? { tone } : {}), content: stat }, box: { x: pad, y: pad, width: w - pad * 2, height: h - pad * 2 } }];
  }
  if (preset === 'person') {
    const side = Math.min(w - pad * 2, h * 0.45);
    const role = text(content.role);
    return [
      { element: { id: `${id}--icon`, content: { kind: 'icon', icon: text(content.icon) ?? 'lucide:user', shape: 'circle' } }, box: { x: (w - side) / 2, y: pad, width: side, height: side } },
      textChild(`${id}--name`, title, 'title', { x: pad, y: pad * 1.5 + side, width: w - pad * 2, height: h * 0.2 }, 'center'),
      ...(role ? [textChild(`${id}--role`, role, 'caption', { x: pad, y: pad * 1.5 + side + h * 0.2, width: w - pad * 2, height: h * 0.17 }, 'center')] : []),
    ];
  }
  if (preset === 'plan') return planChildren(id, content, { w, h, pad }, title, measuring);
  const state = text(content.state) ?? '';
  const note = text(content.note);
  const stateTone = ['positive', 'warning', 'negative', 'neutral', 'primary'].includes(String(content.stateTone)) ? content.stateTone : 'neutral';
  return [
    { element: { id: `${id}--state`, tone: stateTone, content: { kind: 'chip', text: state } }, box: { x: pad, y: pad, width: Math.min(w - pad * 2, presetChipWidth(state, 26, measuring)), height: h * 0.27 } },
    textChild(`${id}--title`, title, 'title', { x: pad, y: pad + h * 0.3, width: w - pad * 2, height: h * 0.32 }),
    ...(note ? [textChild(`${id}--note`, note, 'caption', { x: pad, y: pad + h * 0.62, width: w - pad * 2, height: h * 0.27 })] : []),
  ];
}

export const LABEL_SIDES = ['right', 'left', 'top', 'bottom'] as const;
type LabelSide = (typeof LABEL_SIDES)[number];
const ICON_SHAPES = ['circle', 'rounded', 'square', 'outline', 'plain'] as const;

/**
 * An icon with its label (and an optional sub-label) on any side of it. Code sets the sizes from the
 * panel: the icon is `iconSize` of the panel's height across (0.3 to 0.9; omitted: 0.8 beside the
 * label, 0.5 above or below it), the words take the rest, with one gap between.
 */
function itemChildren(id: string, content: Json, size: { width: number; height: number }, pad: number, title: string): Child[] {
  const { width: w, height: h } = size;
  const side: LabelSide = LABEL_SIDES.find((name) => name === content.labelSide) ?? 'right';
  const across = side === 'left' || side === 'right';
  const share = typeof content.iconSize === 'number' && Number.isFinite(content.iconSize) ? Math.min(0.9, Math.max(0.3, content.iconSize)) : across ? 0.8 : 0.5;
  const shape = ICON_SHAPES.find((name) => name === content.iconShape) ?? 'circle';
  const caption = text(content.caption) ?? text(content.sublabel);
  // Beside the label the icon takes at most 45% of the width left, so a square panel keeps room for words.
  const iconSide = across ? Math.min(h - pad * 2, h * share, (w - pad * 3) * 0.45) : Math.min(w - pad * 2, h * share);
  const icon = (box: Box): Child => ({ element: { id: `${id}--icon`, content: { kind: 'icon', icon: text(content.icon) ?? 'lucide:circle', shape } }, box });
  if (across) {
    const iconBox = { x: side === 'right' ? pad : w - pad - iconSide, y: (h - iconSide) / 2, width: iconSide, height: iconSide };
    const words = { x: side === 'right' ? pad * 2 + iconSide : pad, y: pad, width: w - iconSide - pad * 3, height: h - pad * 2 };
    const align = side === 'right' ? 'left' : 'right';
    return [icon(iconBox), ...labelChildren(id, title, caption, words, align)];
  }
  const iconBox = { x: (w - iconSide) / 2, y: side === 'bottom' ? pad : h - pad - iconSide, width: iconSide, height: iconSide };
  const words = { x: pad, y: side === 'bottom' ? pad * 1.5 + iconSide : pad, width: w - pad * 2, height: h - iconSide - pad * 2.5 };
  return [icon(iconBox), ...labelChildren(id, title, caption, words, 'center')];
}

/** A label alone in the middle of its area, or a label over its sub-label. */
function labelChildren(id: string, title: string, caption: string | undefined, area: Box, align: 'left' | 'center' | 'right'): Child[] {
  const child = (part: string, words: string, style: 'title' | 'caption', box: Box): Child => ({ element: { id: `${id}--${part}`, content: { kind: 'text', text: words, style, align } }, box });
  if (!caption) return [child('title', title, 'title', { ...area, y: area.y + area.height * 0.2, height: area.height * 0.6 })];
  return [
    child('title', title, 'title', { ...area, height: area.height * 0.55 }),
    child('caption', caption, 'caption', { ...area, y: area.y + area.height * 0.55, height: area.height * 0.45 }),
  ];
}

function planChildren(id: string, content: Json, { w, h, pad }: { w: number; h: number; pad: number }, name: string, measuring: Measuring): Child[] {
  const features = (Array.isArray(content.features) ? content.features : []).map(text).filter((item): item is string => item !== undefined).slice(0, 5);
  const badge = text(content.badge);
  const per = text(content.per);
  const row = h * 0.105;
  const top = pad + row * 3.4;
  const badgeWidth = badge ? Math.min(w * 0.5, presetChipWidth(badge, 22, measuring)) : 0;
  return [
    textChild(`${id}--name`, name, 'title', { x: pad, y: pad, width: w - pad * 2, height: row }),
    textChild(`${id}--price`, text(content.price) ?? '', 'title', { x: pad, y: pad + row * 1.1, width: w - pad * 2, height: row * 1.5 }),
    ...(per ? [textChild(`${id}--per`, per, 'caption', { x: pad, y: pad + row * 2.55, width: w - pad * 2, height: row * 0.8 })] : []),
    ...features.flatMap((feature, index): Child[] => [
      { element: { id: `${id}--check-${index + 1}`, tone: 'positive', content: { kind: 'icon', icon: 'lucide:check', shape: 'plain' } }, box: { x: pad, y: top + index * row, width: row * 0.8, height: row * 0.8 } },
      textChild(`${id}--feature-${index + 1}`, feature, 'caption', { x: pad + row, y: top + index * row, width: w - pad * 2 - row, height: row * 0.8 }),
    ]),
    ...(badge ? [{ element: { id: `${id}--badge`, tone: 'accent', content: { kind: 'chip', text: badge } }, box: { x: w - pad - badgeWidth, y: pad, width: badgeWidth, height: row * 0.75 } }] : []),
  ];
}

function pick(content: Json, keys: readonly string[]): Json {
  return Object.fromEntries(keys.filter((key) => content[key] !== undefined).map((key) => [key, content[key]]));
}
