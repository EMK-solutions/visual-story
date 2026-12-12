import { bodyItems, type SpecKeySnapshot, type SpecSize } from '../storyboard-spec';
import type { Size } from './arrange';
import type { ScriptElement } from './cards';
import type { FitRole, Fitted } from './spec-fit';
import { markIds } from './spec-marks';
import type { SpecialContent } from './spec-special';
import { stopNeed } from './stop-card';

/**
 * A stop of a `timeline`: caption, dot and label, whatever the look. The layout asks for
 * it, so an element that shows in any other layout can't be one while it stays on screen.
 * Only the view of a zoom into it shows it elsewhere.
 */
export const STOP: SpecialContent = {
  kind: 'stop',
  name: 'a stop of a timeline',
  parts: ['dot'],
  handles: (uses) => uses.some(({ layout }) => layout === 'timeline'),
  conflicts: (uses) => uses.some(({ layout, isZoomed }) => layout !== 'timeline' && !isZoomed),
  fit: stopFit,
  elements: ({ id, item, parentId, fit, changesShape }) => {
    const titleId = `${id}-title`;
    const dotId = `${id}-dot`;
    const { label, caption, icon, tone } = item;
    const [captionId] = markIds(id, { caption });
    const words = (partId: string, text: string, style: 'title' | 'caption', lines: 2 | undefined): ScriptElement => ({ id: partId, parentId: id, content: { kind: 'text', text, style, ...(lines ? { lines } : {}) } });
    return [
      {
        id,
        content: { kind: 'card', variant: 'stop', titleId, ...(captionId ? { captionId } : {}), dotId, surface: 'none', align: 'center', ...(fit.width !== undefined ? { width: fit.width } : {}) },
        ...(changesShape ? { fit: 'reflow' as const } : {}),
        ...(tone ? { tone } : {}),
        ...(parentId ? { parentId } : {}),
      },
      { id: dotId, parentId: id, content: icon ? { kind: 'icon', icon, shape: 'circle' } : { kind: 'shape', shape: 'circle' }, tone: tone ?? 'accent' },
      words(titleId, label, 'title', fit.lines),
      ...(captionId && caption !== undefined ? [words(captionId, caption, 'caption', fit.captionLines)] : []),
    ];
  },
  // As the title of the picture of a zoom into it, it is its label alone.
  formOf: (look) => (look === 'named' ? 'title' : 'whole'),
  drawnAs: (form) => (form === 'title' ? 'text' : 'stop'),
};

/** The scale a size aims for, with labels on two lines if it must, and the largest it uses. The type of a stop is 33 px at scale 1. */
const AIMS: Readonly<Record<SpecSize, { target: number; most: number }>> = {
  small: { target: 1.25, most: 1.5 },
  normal: { target: 1.25, most: 1.5 },
  large: { target: 1.5, most: 1.75 },
  hero: { target: 1.75, most: 2 },
};
/** A stop in a narrow cell of `widths` is drawn at least this large, where its words let it: 23 px type. */
const LEAST_SCALE = 0.7;

/**
 * The width of a stop is that of its cell, at the scale its picture aims for. All stops
 * share it, so one with a wider cell is drawn larger. A caption takes two lines before
 * it makes the stops smaller.
 */
function stopFit({ item, spots: [spot] }: FitRole, cell: Size | undefined): Fitted {
  const caption = spot?.caption;
  if (!spot || !cell) return { width: Math.max(stopNeed(item.label, 1), caption === undefined ? 0 : stopNeed(caption, 1)) };
  const { snapshot, index } = spot;
  const own = Math.max(stopNeed(item.label, 2), caption === undefined ? 0 : stopNeed(caption, 2));
  const { target, most } = AIMS[snapshot.size ?? 'normal'];
  const widest = cell.width * widestShare(snapshot, index);
  const items = bodyItems(snapshot);
  const labels = (lines: 1 | 2): number => Math.max(...items.map(({ label }) => stopNeed(label, lines)));
  const captions = Math.max(0, ...items.flatMap((each) => (each.caption === undefined ? [] : [stopNeed(each.caption, 2)])));
  const shared = Math.max(widest / most, captions, Math.min(labels(1), Math.max(labels(2), widest / target)));
  const width = Math.ceil(Math.max(own, Math.min(shared, cell.width / LEAST_SCALE)));
  return { width, ...(stopNeed(item.label, 1) > width ? { lines: 2 } : {}), ...(caption !== undefined && stopNeed(caption, 1) > width ? { captionLines: 2 } : {}) };
}

/** How much wider than its own cell the widest one is. */
const widestShare = ({ widths }: SpecKeySnapshot, index: number): number => (widths?.[index] ? Math.max(...widths) / widths[index] : 1);
