import type { ElementState, FrameLayout, LayoutAlign, LayoutChild, LayoutTrack } from './types';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface TrackSpan {
  start: number;
  size: number;
}

/**
 * Absolute boxes for every element named in a grid or flex still.
 * This is the preparation step: playback reads the boxes, not the layout.
 */
export function measureLayout(layout: FrameLayout, bounds?: Box): Record<string, ElementState> {
  const area = bounds ?? layout.box;
  if (!area) throw new Error('A frame layout needs a box');
  const pad = layout.padding ?? 0;
  const inner = {
    x: area.x + pad,
    y: area.y + pad,
    width: Math.max(0, area.width - pad * 2),
    height: Math.max(0, area.height - pad * 2),
  };
  const gap = layout.gap ?? 0;
  const placed = layout.display === 'grid' ? placeGrid(layout, inner, gap) : placeFlex(layout, inner, gap);
  const states: Record<string, ElementState> = {};
  for (const item of placed) {
    if (item.child.id) states[item.child.id] = { ...item.box, opacity: 1 };
    if (item.child.layout) Object.assign(states, measureLayout(item.child.layout, item.box));
  }
  return states;
}

function placeGrid(layout: FrameLayout, inner: Box, gap: number): Array<{ child: LayoutChild; box: Box }> {
  const columns = resolveTracks(layout.columns ?? [{ fr: 1 }], gap, inner.width);
  const rows = resolveTracks(layout.rows ?? [{ fr: 1 }], gap, inner.height);
  let auto = 0;
  return layout.children.map((child) => {
    const column = child.column != null ? child.column - 1 : auto % columns.length;
    const row = child.row != null ? child.row - 1 : Math.floor(auto / columns.length);
    if (child.column == null && child.row == null) auto += 1;
    const cellX = spanOf(columns, column, child.columnSpan ?? 1, gap);
    const cellY = spanOf(rows, row, child.rowSpan ?? 1, gap);
    const cell = { x: inner.x + cellX.start, y: inner.y + cellY.start, width: cellX.size, height: cellY.size };
    return { child, box: boxInCell(cell, child, child.justify ?? layout.justify, child.align ?? layout.align) };
  });
}

function placeFlex(layout: FrameLayout, inner: Box, gap: number): Array<{ child: LayoutChild; box: Box }> {
  const column = (layout.direction ?? 'column') === 'column';
  const mainLimit = column ? inner.height : inner.width;
  const crossLimit = column ? inner.width : inner.height;
  const mains = layout.children.map((child) => (column ? child.height : child.width));
  const fixed = mains.reduce<number>((sum, size) => sum + (size ?? 0), 0);
  const gaps = Math.max(0, layout.children.length - 1) * gap;
  const unsized = mains.filter((size) => size == null).length;
  const share = unsized > 0 ? Math.max(0, mainLimit - gaps - fixed) / unsized : 0;
  const sizes = mains.map((size) => size ?? share);
  const used = sizes.reduce((sum, size) => sum + size, 0) + gaps;
  const justify = layout.justify ?? 'start';
  const lead = justify === 'center' ? (mainLimit - used) / 2 : justify === 'end' ? mainLimit - used : 0;
  const between =
    justify === 'space-between' && layout.children.length > 1 ? (mainLimit - (used - gaps)) / (layout.children.length - 1) : gap;
  let cursor = justify === 'space-between' ? 0 : lead;
  return layout.children.map((child, index) => {
    const main = sizes[index] ?? 0;
    const crossSize = column ? child.width : child.height;
    const align = child.align ?? layout.align ?? (crossSize == null ? 'stretch' : 'center');
    const cross = crossSize ?? crossLimit;
    const crossLead = align === 'center' ? (crossLimit - cross) / 2 : align === 'end' ? crossLimit - cross : 0;
    const box = column
      ? { x: inner.x + crossLead, y: inner.y + cursor, width: cross, height: main }
      : { x: inner.x + cursor, y: inner.y + crossLead, width: main, height: cross };
    cursor += main + (index < layout.children.length - 1 ? between : 0);
    return { child, box };
  });
}

function boxInCell(
  cell: Box,
  child: LayoutChild,
  justify: LayoutAlign | 'space-between' | undefined,
  align: LayoutAlign | undefined,
): Box {
  const width = child.width ?? cell.width;
  const height = child.height ?? cell.height;
  const placeX = child.width == null ? 'stretch' : (justify ?? 'center');
  const placeY = child.height == null ? 'stretch' : (align ?? 'center');
  return {
    x: along(cell.x, cell.width, width, placeX),
    y: along(cell.y, cell.height, height, placeY),
    width,
    height,
  };
}

function along(start: number, limit: number, size: number, align: LayoutAlign | 'space-between'): number {
  if (align === 'center') return start + (limit - size) / 2;
  if (align === 'end') return start + limit - size;
  return start;
}

function resolveTracks(tracks: LayoutTrack[], gap: number, total: number): TrackSpan[] {
  const gaps = Math.max(0, tracks.length - 1) * gap;
  const fixed = tracks.reduce<number>((sum, track) => sum + (typeof track === 'number' ? track : 0), 0);
  const fractions = tracks.reduce<number>((sum, track) => sum + (typeof track === 'number' ? 0 : track.fr), 0);
  const share = fractions > 0 ? Math.max(0, total - gaps - fixed) / fractions : 0;
  let cursor = 0;
  return tracks.map((track, index) => {
    const size = typeof track === 'number' ? track : track.fr * share;
    const start = cursor;
    cursor += size + (index < tracks.length - 1 ? gap : 0);
    return { start, size };
  });
}

function spanOf(tracks: TrackSpan[], index: number, span: number, gap: number): TrackSpan {
  const slice = tracks.slice(index, index + span);
  const first = slice[0];
  if (!first || slice.length === 0) throw new Error(`Layout cell ${index + 1} is outside the grid`);
  const size = slice.reduce((sum, track) => sum + track.size, 0) + gap * Math.max(0, slice.length - 1);
  return { start: first.start, size };
}
