import { describe, expect, it } from 'vitest';
import { AREA_TEMPLATES, AREA_TEMPLATE_NAMES, gridOf } from '../areas/templates';
import type { AreaGridSpec } from '../areas/types';

const where = 'Snapshot "p2": areas';
const grid = (spec: AreaGridSpec) => gridOf(spec, undefined, where);
const rowsOf = (lines: string[]) => lines.map((line) => line.split(' '));

describe('AREA_TEMPLATES', () => {
  const expected: Record<string, { rows: string[]; columns: string[]; rowTracks: string[] }> = {
    main: { rows: ['main'], columns: ['1fr'], rowTracks: ['1fr'] },
    'header-main': { rows: ['header', 'main'], columns: ['1fr'], rowTracks: ['auto', '1fr'] },
    'header-main-footer': { rows: ['header', 'main', 'footer'], columns: ['1fr'], rowTracks: ['auto', '1fr', 'auto'] },
    columns: { rows: ['a b c'], columns: ['1fr', '1fr', '1fr'], rowTracks: ['1fr'] },
    'header-columns': { rows: ['header header header', 'a b c'], columns: ['1fr', '1fr', '1fr'], rowTracks: ['auto', '1fr'] },
    rows: { rows: ['top', 'bottom'], columns: ['1fr'], rowTracks: ['1fr', '1fr'] },
    'aside-main': { rows: ['aside main'], columns: ['25%', '1fr'], rowTracks: ['1fr'] },
    'main-aside': { rows: ['main aside'], columns: ['1fr', '25%'], rowTracks: ['1fr'] },
    'holy-grail': { rows: ['header header header', 'aside-l main aside-r', 'footer footer footer'], columns: ['20%', '1fr', '20%'], rowTracks: ['auto', '1fr', 'auto'] },
    'nav-main': { rows: ['nav main'], columns: ['22%', '1fr'], rowTracks: ['1fr'] },
    compare: { rows: ['header header', 'before after'], columns: ['1fr', '1fr'], rowTracks: ['auto', '1fr'] },
  };

  it.each(AREA_TEMPLATE_NAMES)('expands %s to its grid and tracks', (name) => {
    const want = expected[name];
    expect(grid({ template: name })).toEqual({
      rows: rowsOf(want?.rows ?? []),
      columns: want?.columns,
      rowTracks: want?.rowTracks,
      divider: name === 'compare',
      template: name,
      faults: [],
    });
    expect(AREA_TEMPLATES[name].use.length).toBeGreaterThan(0);
  });

  it('gives columns and header-columns 2 to 4 columns', () => {
    expect(grid({ template: 'columns', columns: ['1fr', '2fr'] }).rows).toEqual([['a', 'b']]);
    expect(grid({ template: 'columns', columns: ['1fr', '1fr', '1fr', '1fr'] }).rows).toEqual([['a', 'b', 'c', 'd']]);
    expect(grid({ template: 'header-columns', columns: ['1fr', '1fr'] }).rows).toEqual([['header', 'header'], ['a', 'b']]);
    expect(grid({ template: 'header-columns', columns: ['1fr', '1fr', '1fr', '1fr'] }).rows).toEqual([['header', 'header', 'header', 'header'], ['a', 'b', 'c', 'd']]);
    expect(grid({ template: 'header-columns' }).columns).toEqual(['1fr', '1fr', '1fr']);
  });

  it('turns 5 columns into a fault', () => {
    expect(grid({ template: 'columns', columns: ['1fr', '1fr', '1fr', '1fr', '1fr'] }).faults).toEqual([`${where}: the template "columns" has 2 to 4 columns; "columns" lists 5.`]);
  });
});

describe('gridOf', () => {
  it('keeps the grid of a template with new widths', () => {
    const result = grid({ template: 'nav-main', columns: ['30%', '1fr'] });
    expect(result.rows).toEqual([['nav', 'main']]);
    expect(result.columns).toEqual(['30%', '1fr']);
    expect(result.faults).toEqual([]);
  });

  it('turns tracks that do not match the grid into faults', () => {
    expect(grid({ template: 'header-main', rows: ['auto', '1fr', 'auto'] }).faults).toEqual([`${where}: the grid has 2 rows; "rows" lists 3.`]);
    expect(grid({ template: 'aside-main', columns: ['1fr'] }).faults).toEqual([`${where}: the grid has 2 columns; "columns" lists 1.`]);
  });

  it('turns a word that is no template into a fault', () => {
    expect(grid({ template: 'header-mian' }).faults).toEqual([
      `${where}: "header-mian" is not an area template (${AREA_TEMPLATE_NAMES.join(', ')}). For a grid of one area write ["header-mian"].`,
    ]);
  });

  it('reads a string with spaces or "/" as a grid', () => {
    expect(grid({ template: 'aside-l main aside-r' }).rows).toEqual([['aside-l', 'main', 'aside-r']]);
    expect(grid({ template: 'header / main' }).rows).toEqual([['header'], ['main']]);
    expect(grid({ template: 'header / main' }).template).toBeUndefined();
  });

  it('draws the divider of compare unless turned off', () => {
    expect(grid({ template: 'compare' }).divider).toBe(true);
    expect(grid({ template: 'compare', divider: false }).divider).toBe(false);
    expect(grid({ template: ['a b'], divider: true }).divider).toBe(true);
  });

  it('gives tracks by role when the grid gives none (D6)', () => {
    expect(grid({ template: ['header', 'main'] })).toMatchObject({ columns: ['1fr'], rowTracks: ['auto', '1fr'] });
    expect(grid({ template: ['aside main'] })).toMatchObject({ columns: ['25%', '1fr'], rowTracks: ['1fr'] });
    expect(grid({ template: ['nav main'] })).toMatchObject({ columns: ['22%', '1fr'], rowTracks: ['1fr'] });
    expect(grid({ template: ['header main'] })).toMatchObject({ columns: ['1fr', '1fr'], rowTracks: ['1fr'] });
    expect(grid({ template: ['now next later'] })).toMatchObject({ columns: ['1fr', '1fr', '1fr'], rowTracks: ['1fr'] });
    expect(grid({ template: ['header header', '. main'] })).toMatchObject({ rowTracks: ['auto', '1fr'] });
  });

  it('leaves out of a line\'s default a cell that spans the whole grid that way (FA P5.8a)', () => {
    expect(grid({ template: ['header header', 'aside main'] })).toMatchObject({ columns: ['25%', '1fr'], rowTracks: ['auto', '1fr'] });
    expect(grid({ template: ['header header', 'nav main'] })).toMatchObject({ columns: ['22%', '1fr'], rowTracks: ['auto', '1fr'] });
    expect(grid({ template: ['header header', 'nav main', 'footer footer'] })).toMatchObject({ columns: ['22%', '1fr'], rowTracks: ['auto', '1fr', 'auto'] });
    // A nav that spans every row takes no part in a row's default; the header beside it still does.
    expect(grid({ template: ['nav header', 'nav main'] })).toMatchObject({ columns: ['22%', '1fr'], rowTracks: ['auto', '1fr'] });
    // A cell that spans only part of the width still counts.
    expect(grid({ template: ['header header main', 'aside left main'] })).toMatchObject({ columns: ['1fr', '1fr', '1fr'] });
  });

  it('lets a roles override change a default', () => {
    expect(gridOf({ template: ['agenda main'] }, { agenda: 'nav' }, where).columns).toEqual(['22%', '1fr']);
    expect(gridOf({ template: ['header', 'main'] }, { header: 'section' }, where).rowTracks).toEqual(['1fr', '1fr']);
  });

  it('gives no tracks by role inside a split: every track without a size is 1fr', () => {
    expect(gridOf({ template: ['aside-top', 'aside-bottom'] }, undefined, where, false)).toMatchObject({ columns: ['1fr'], rowTracks: ['1fr', '1fr'] });
    expect(gridOf({ template: ['header-title header-logo'], columns: ['3fr', '1fr'] }, undefined, where, false)).toMatchObject({ columns: ['3fr', '1fr'], rowTracks: ['1fr'] });
    expect(gridOf({ template: 'compare' }, undefined, where, false)).toMatchObject({ rowTracks: ['auto', '1fr'] });
  });
});
