import { describe, expect, it } from 'vitest';
import { drawingContrast } from '../drawing-contrast';
import { drawingContentSchema } from '../drawing';
import { drawingToneColour } from '../theme';
import { designFaults } from '../free/design-faults';
import { THEME_PRESETS, withThemePreset } from '../theme-presets';
import type { Element, Project } from '../types';

const drawing = (parts: unknown[], extra: Partial<Element> = {}): Element => ({ id: 'scene', content: { kind: 'drawing', width: 1000, height: 500, parts }, ...extra }) as Element;
const word = (fill: string | undefined, text = 'Manager', at = { x: 10, y: 40 }, extra: Record<string, unknown> = {}) => ({ tag: 'text', attrs: { ...at, fontSize: 60, ...(fill ? { fill } : {}), ...extra }, text });
const rect = (fill: string | undefined, extra: Record<string, unknown> = {}) => ({ tag: 'rect', attrs: { x: 0, y: 0, width: 200, height: 100, ...(fill ? { fill } : {}), ...extra } });

const BOX = { x: 100, y: 100, width: 1600, height: 800, opacity: 1 };
const FRAME = { x: 0, y: 0, width: 1920, height: 1080, opacity: 1 };
/** A project with one key picture showing every element, the drawing `scene` in `BOX` (scale 1.6: a word at (10, 40) lies at (116, 164)). */
const project = (elements: Element[], theme?: Project['theme'], states: Record<string, typeof BOX> = {}): Project => {
  const all = Object.fromEntries(elements.map((element) => [element.id, states[element.id] ?? BOX]));
  return {
    story: { elements, snapshots: [{ id: 'p1', title: 'P1', kind: 'key', camera: { x: 0, y: 0, width: 1920, height: 1080 }, states: all }] },
    frame: { designWidth: 1920, designHeight: 1080 },
    ...(theme ? { theme } : {}),
  } as unknown as Project;
};
const midnight = { palette: {}, background: '#0b1220' };
const lines = (p: Project) => drawingContrast(p).faults.map(({ line }) => line);
const warnings = (p: Project) => drawingContrast(p).warnings.map(({ line }) => line);
const plate: Element = { id: 'plate', content: { kind: 'plate' } } as Element;

describe('theme colours of a drawing', () => {
  it('are the near-white, the near-black and the stage of the theme', () => {
    for (const preset of Object.values(THEME_PRESETS)) {
      expect(drawingToneColour('light', preset.palette, preset.background)).toBe(preset.palette.surface);
      expect(drawingToneColour('dark', preset.palette, preset.background)).toBe(preset.palette.ink);
      expect(drawingToneColour('stage', preset.palette, preset.background)).toBe(preset.background);
    }
  });

  it('are the default theme when the palette leaves a role out; ink, surface and the roles are unchanged', () => {
    expect(drawingToneColour('light', {}, '#0b1220')).toBe('#f8fafc');
    expect(drawingToneColour('dark', {}, '#0b1220')).toBe('#0f172a');
    expect(drawingToneColour('ink', {}, '#0b1220')).toBe('#0f172a');
    expect(drawingToneColour('surface', { surface: '#fefefe' }, '#0b1220')).toBe('#fefefe');
    expect(drawingToneColour('warning', { warning: '#123456' }, '#0b1220')).toBe('#123456');
  });

  it('are valid colours of a drawing, in fills, strokes and gradient stops', () => {
    const content = { kind: 'drawing', width: 10, height: 10, gradients: [{ id: 'g', kind: 'linear', stops: [{ offset: 0, color: 'tone:light' }, { offset: 1, color: 'tone:stage' }] }], parts: [{ tag: 'rect', attrs: { x: 0, y: 0, width: 5, height: 5, fill: 'tone:dark', stroke: 'url(#g)' } }, { tag: 'rect', attrs: { fill: 'tone:surface' } }] };
    expect(drawingContentSchema.safeParse(content).success).toBe(true);
    expect(drawingContentSchema.safeParse({ ...content, parts: [{ tag: 'rect', attrs: { fill: 'tone:other' } }] }).success).toBe(false);
  });
});

describe('faults on the bare stage', () => {
  it('names dark words on the dark stage, as one line for the drawing with its words, advising the tone that shows', () => {
    const faults = lines(project([drawing([word('#0f172a'), word('#1e293b', 'Candidate', { x: 10, y: 90 })])], midnight));
    expect(faults).toHaveLength(1);
    expect(faults[0]).toMatch(/^scene: in the drawing, the words "Manager", "Candidate" hardly show on the stage \(contrast 1\.\d\d\); use tone:light, or another colour that shows on the stage$/);
    expect(drawingContrast(project([drawing([word('#0f172a')])], midnight)).faults[0]?.id).toBe('scene');
    expect(lines(project([drawing([word('#f8fafc')])], { palette: {}, background: '#f8fafc' }))[0]).toContain('use tone:dark');
  });

  it('judges tone:ink like any tone: dark ink on the dark stage faults, on Daylight it does not', () => {
    expect(lines(project([drawing([word('tone:ink')])], { palette: { ink: '#0f172a' }, background: '#0b1220' }))).toHaveLength(1);
    expect(lines(project([drawing([word('tone:ink')])], { palette: { ink: '#0f172a' }, background: '#f8fafc' }))).toEqual([]);
  });

  it('passes tone:light on the dark stage and tone:dark on the light one, and faults them the other way round', () => {
    expect(lines(project([drawing([word('tone:light')])], midnight))).toEqual([]);
    expect(lines(project([drawing([word('tone:dark')])], { palette: {}, background: '#f8fafc' }))).toEqual([]);
    expect(lines(project([drawing([word('tone:dark')])], midnight))).toHaveLength(1);
    expect(lines(project([drawing([word('tone:stage')])], midnight))).toHaveLength(1);
    expect(lines(project([drawing([word('tone:surface')])], { palette: {}, background: '#f8fafc' }))).toHaveLength(1);
  });

  it('is the Daylight run: #0f172a shows, #f8fafc does not', () => {
    expect(lines(withThemePreset(project([drawing([word('#0f172a')])]), 'daylight'))).toEqual([]);
    expect(lines(withThemePreset(project([drawing([word('#f8fafc')])]), 'daylight'))).toHaveLength(1);
  });

  it('finds words nested in groups, and those that take the fill of their group or SVG black', () => {
    const group = { tag: 'g', attrs: { fill: '#0f172a' }, children: [{ tag: 'g', children: [{ tag: 'text', attrs: { x: 1, y: 1 }, text: 'Deep' }] }] };
    expect(lines(project([drawing([group])], midnight))[0]).toContain('"Deep"');
    expect(lines(project([drawing([word(undefined)])], midnight))).toHaveLength(1);
  });

  it('lists each word once, skips blank ones, and shows the contrast with two decimals', () => {
    const faults = lines(project([drawing([word('#3a4658', 'Twice'), word('#3a4658', 'Twice', { x: 10, y: 90 }), word('#3a4658', '  ')])], midnight));
    expect(faults[0]).toMatch(/the words "Twice" hardly show on the stage \(contrast \d\.\d\d\)/);
  });

  it('finds nothing in a drawing without words, with a gradient, an alpha colour, or one no key picture shows', () => {
    expect(lines(project([drawing([rect('#000000')])], midnight))).toEqual([]);
    expect(lines(project([drawing([word('url(#sky)')])], midnight))).toEqual([]);
    expect(lines(project([drawing([word('#0f172acc')])], midnight))).toEqual([]);
    const hidden = project([drawing([word('#0f172a')])], midnight, { scene: { ...BOX, opacity: 0 } });
    expect(lines(hidden)).toEqual([]);
  });

  it('does not judge words moved by a transform', () => {
    expect(lines(project([drawing([word('#0f172a', 'Turned', { x: 10, y: 40 }, { transform: 'rotate(10)' })])], midnight))).toEqual([]);
  });
});

describe('only where the ground is sure: another element beneath', () => {
  it('skips a drawing on a plate, a card, a wider drawing or its parent', () => {
    const under = (other: Element) => lines(project([other, drawing([word('#0f172a')], { id: 'scene' })], midnight, { [other.id]: FRAME }));
    expect(under(plate)).toEqual([]);
    expect(under({ id: 'card', content: { kind: 'card', titleId: 't' } } as Element)).toEqual([]);
    expect(under({ id: 'board', content: { kind: 'drawing', width: 10, height: 10, parts: [] } } as Element)).toEqual([]);
    const child = project([{ id: 'card', content: { kind: 'card', titleId: 't' } } as Element, drawing([word('#0f172a')], { parentId: 'card' })], midnight, { card: FRAME, scene: { ...BOX, detached: true } as typeof BOX });
    expect(lines(child)).toEqual([]);
  });

  it('still judges it when the other element is elsewhere on the frame, or is a text', () => {
    const elsewhere = { ...BOX, x: 1750, width: 100, height: 100 };
    expect(lines(project([plate, drawing([word('#0f172a')])], midnight, { plate: elsewhere }))).toHaveLength(1);
    const heading = { id: 'heading', content: { kind: 'text', text: 'Hiring', style: 'title' } } as Element;
    expect(lines(project([heading, drawing([word('#0f172a')])], midnight, { heading: FRAME }))).toHaveLength(1);
  });
});

describe('only where the ground is sure: shapes of the drawing', () => {
  it('judges a word against an opaque shape under its anchor, not against the stage', () => {
    const faults = lines(project([drawing([rect('tone:light'), word('tone:light')])], midnight));
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('hardly show on the shape behind them');
    expect(lines(project([drawing([rect('tone:light'), word('tone:dark')])], midnight))).toEqual([]);
    expect(lines(project([drawing([rect('tone:dark'), rect('tone:light'), word('tone:dark')])], midnight))).toEqual([]);
  });

  it('ignores a shape drawn after the word, one elsewhere and one with no fill', () => {
    expect(lines(project([drawing([word('tone:light'), rect('tone:light')])], midnight))).toEqual([]);
    expect(lines(project([drawing([rect('tone:light', { x: 500 }), word('tone:light')])], midnight))).toEqual([]);
    expect(lines(project([drawing([rect('none'), word('tone:dark')])], midnight))).toHaveLength(1);
  });

  it('treats a tint under 60% as the stage, and skips a shape 60 to 95% opaque', () => {
    expect(lines(project([drawing([rect('tone:light', { fillOpacity: 0.15 }), word('#0f172a')])], midnight))).toHaveLength(1);
    expect(lines(project([drawing([rect('tone:light', { fillOpacity: 0.8 }), word('#0f172a')])], midnight))).toEqual([]);
    expect(lines(project([drawing([rect('tone:light', { opacity: 0.7 }), word('#f8fafc')])], midnight))).toEqual([]);
    expect(lines(project([drawing([rect('tone:light', { fillOpacity: 0.96 }), word('#f8fafc')])], midnight))).toHaveLength(1);
  });

  it('skips a transformed shape, a gradient shape and an alpha colour shape', () => {
    expect(lines(project([drawing([rect('tone:light', { transform: 'translate(900 0)' }), word('tone:light')])], midnight))).toEqual([]);
    expect(lines(project([drawing([rect('url(#sky)'), word('tone:light')])], midnight))).toEqual([]);
    expect(lines(project([drawing([rect('#ffffffcc'), word('tone:light')])], midnight))).toEqual([]);
  });

  it('knows circles and ellipses exactly, polygons and straight paths by their outline', () => {
    const on = (shape: unknown, at = { x: 50, y: 50 }) => lines(project([drawing([shape, word('#f8fafc', 'On', at)])], midnight));
    const fill = { fill: '#ffffff' };
    expect(on({ tag: 'circle', attrs: { cx: 50, cy: 50, r: 40, ...fill } })).toHaveLength(1);
    expect(on({ tag: 'circle', attrs: { cx: 50, cy: 50, r: 40, ...fill } }, { x: 85, y: 85 })).toEqual([]);
    expect(on({ tag: 'ellipse', attrs: { cx: 50, cy: 50, rx: 40, ry: 30, ...fill } })).toHaveLength(1);
    expect(on({ tag: 'ellipse', attrs: { cx: 50, cy: 50, rx: 40, ry: 30, ...fill } }, { x: 85, y: 70 })).toHaveLength(0);
    expect(on({ tag: 'polygon', attrs: { points: '0,0 100,0 100,100 0,100', ...fill } })).toHaveLength(1);
    expect(on({ tag: 'polygon', attrs: { points: '0,0 100,0 0,100', ...fill } }, { x: 90, y: 90 })).toEqual([]);
    expect(on({ tag: 'path', attrs: { d: 'M0 0 L100 0 L100 100 L0 100 Z', ...fill } })).toHaveLength(1);
    expect(on({ tag: 'path', attrs: { d: 'M0 0 h100 v100 h-100 z', ...fill } })).toHaveLength(1);
  });

  it('skips a word whose anchor lies in the box of a curve or an arc, where the shape is not sure', () => {
    const curve = { tag: 'path', attrs: { d: 'M0 0 C 50 0 100 50 100 100 L0 100 Z', fill: '#ffffff' } };
    const arc = { tag: 'path', attrs: { d: 'M10 50 A 40 40 0 0 1 90 50 Z', fill: '#ffffff' } };
    expect(lines(project([drawing([curve, word('#f8fafc', 'On', { x: 50, y: 50 })])], midnight))).toEqual([]);
    expect(lines(project([drawing([arc, word('#f8fafc', 'On', { x: 50, y: 20 })])], midnight))).toEqual([]);
    // far away from the box, the stage is the ground
    expect(lines(project([drawing([curve, word('#0f172a', 'Away', { x: 600, y: 300 })])], midnight))).toHaveLength(1);
  });
});

describe('warnings for the theme meaning tones', () => {
  it('records a word in a meaning tone as a warning, never as a fault, with the contrast', () => {
    const p = project([drawing([word('tone:negative', '91%')])], { palette: { negative: '#be123c' }, background: '#0b1220' });
    expect(lines(p)).toEqual([]);
    expect(warnings(p)).toEqual([expect.stringMatching(/^scene: the words "91%" in tone:negative show at contrast \d\.\d\d on the stage$/)]);
  });

  it('records one on a shape too, and keeps ink, light, dark, stage and hex as faults', () => {
    const p = project([drawing([rect('tone:light'), word('tone:warning', 'Late')])], { palette: { warning: '#fbbf24' }, background: '#0b1220' });
    expect(warnings(p)[0]).toContain('on the shape behind them');
    for (const fill of ['tone:ink', 'tone:dark', 'tone:stage', '#0f172a']) expect(lines(project([drawing([word(fill)])], midnight))).toHaveLength(1);
    expect(warnings(project([drawing([word('tone:ink')])], midnight))).toEqual([]);
  });

  it('records nothing for a meaning tone that shows', () => {
    expect(warnings(project([drawing([word('tone:positive')])], { palette: { positive: '#4ade80' }, background: '#0b1220' }))).toEqual([]);
  });
});

describe('designFaults with drawing words', () => {
  it('carries the faults of a drawing a key picture shows, and no warnings', () => {
    const p = project([drawing([word('#0f172a'), word('tone:negative', 'Red', { x: 10, y: 90 })])], { palette: { negative: '#be123c' }, background: '#0b1220' });
    const text = designFaults(p).join(' ');
    expect(text).toContain('hardly show on the stage');
    expect(text).not.toContain('Red');
  });
});
