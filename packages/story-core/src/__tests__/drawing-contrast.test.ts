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

describe('whitelist: a plain solid shape under the word', () => {
  const on = (shape: unknown, fill: string, at = { x: 100, y: 50 }) => lines(project([drawing([shape, word(fill, 'On', at)])], midnight));
  const box = (extra: Record<string, unknown> = {}) => rect('tone:light', extra);

  it('judges a word against the solid rect, circle or ellipse under its anchor, not against the stage', () => {
    const faults = on(box(), 'tone:light');
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('hardly show on the shape behind them');
    expect(faults[0]).toContain('use a colour that shows on the shape behind them');
    expect(on(box(), 'tone:dark')).toEqual([]);
    expect(on({ tag: 'circle', attrs: { cx: 100, cy: 50, r: 60, fill: '#ffffff' } }, '#f8fafc')).toHaveLength(1);
    expect(on({ tag: 'ellipse', attrs: { cx: 100, cy: 50, rx: 80, ry: 40, fill: '#ffffff' } }, '#f8fafc')).toHaveLength(1);
  });

  it('judges the last shape under the word, and skips a later part over it', () => {
    expect(lines(project([drawing([rect('tone:dark'), rect('tone:light'), word('tone:dark', 'On', { x: 100, y: 50 })])], midnight))).toEqual([]);
    expect(lines(project([drawing([box(), word('tone:light', 'On', { x: 100, y: 50 }), rect('tone:dark')])], midnight))).toEqual([]);
    expect(lines(project([drawing([box(), rect('#ffffff', { x: 50, fillOpacity: 0.5 }), word('#f8fafc', 'On', { x: 100, y: 50 })])], midnight))).toEqual([]);
  });

  it('skips a shape that is translucent, in a faded or moved group, with a gradient or an alpha fill, or no fill', () => {
    for (const shape of [box({ fillOpacity: 0.9 }), box({ opacity: 0.5 }), rect('url(#sky)'), rect('#ffffffcc'), rect('none', { stroke: '#ffffff', strokeWidth: 4 })]) expect(on(shape, '#f8fafc')).toEqual([]);
    const group = (attrs: Record<string, unknown>) => ({ tag: 'g', attrs, children: [box(), word('#f8fafc', 'On', { x: 100, y: 50 })] });
    for (const attrs of [{ opacity: 0.5 }, { fillOpacity: 0.5 }, { transform: 'translate(900 0)' }]) expect(lines(project([drawing([group(attrs)])], midnight))).toEqual([]);
    expect(on(box({ transform: 'translate(900 0)' }), '#f8fafc')).toEqual([]);
  });

  it('keeps the word off the stroke of the shape and off the rounded corners of a rect', () => {
    const framed = rect('tone:light', { x: 0, y: 0, width: 200, height: 100, stroke: '#0b1220', strokeWidth: 30 });
    expect(on(framed, '#f8fafc', { x: 10, y: 50 })).toEqual([]);
    expect(on(framed, '#f8fafc', { x: 100, y: 50 })).toHaveLength(1);
    const round = rect('tone:light', { rx: 30 });
    expect(on(round, '#f8fafc', { x: 5, y: 5 })).toEqual([]);
    expect(on(round, '#f8fafc', { x: 100, y: 50 })).toHaveLength(1);
    const circle = { tag: 'circle', attrs: { cx: 100, cy: 50, r: 40, fill: '#ffffff' } };
    expect(on(circle, '#f8fafc', { x: 135, y: 50 })).toHaveLength(1);
    expect(on(circle, '#f8fafc', { x: 139, y: 50 })).toHaveLength(1);
    expect(on(circle, '#f8fafc', { x: 150, y: 50 })).toEqual([]);
  });

  it('skips a word on any other kind of part: polygon, polyline, path, line', () => {
    for (const shape of [
      { tag: 'polygon', attrs: { points: '0,0 300,0 300,200 0,200', fill: '#ffffff' } },
      { tag: 'polyline', attrs: { points: '0,0 300,0 300,200 0,200', fill: '#ffffff' } },
      { tag: 'path', attrs: { d: 'M0 0 L300 0 L300 200 L0 200 Z', fill: '#ffffff' } },
    ]) expect(on(shape, '#f8fafc')).toEqual([]);
  });
});

describe('whitelist: the bare ground only where no part of the drawing may paint', () => {
  const bare = (shapes: unknown[], fill = '#0f172a', at = { x: 600, y: 300 }) => lines(project([drawing([...shapes, word(fill, 'Bare', at)])], midnight));

  it('faults a dark word on a bare stage, and skips it when a part of the drawing may paint there', () => {
    expect(bare([])).toHaveLength(1);
    expect(bare([rect('#ffffff', { x: 500, y: 250, width: 200, height: 100 })], '#0f172a', { x: 100, y: 100 })).toHaveLength(1);
    expect(bare([rect('none', { x: 500, y: 250, width: 200, height: 100, stroke: '#ffffff', strokeWidth: 4 })])).toEqual([]);
    expect(bare([rect('none', { x: 500, y: 250, width: 200, height: 100 })])).toHaveLength(1);
  });

  it('skips the round-4 probes: arc with small unequal radii, a donut ring, a thick line, a stroked rect, an odd polygon', () => {
    const arc = { tag: 'path', attrs: { d: 'M 100 400 a 1 10 0 0 0 100 0 Z', fill: '#ffffff' } };
    expect(lines(project([drawing([arc, word('#0f172a', 'W', { x: 150, y: 100 })])], midnight))).toEqual([]);
    const ring = { tag: 'circle', attrs: { cx: 300, cy: 250, r: 150, fill: 'none', stroke: '#f8fafc', strokeWidth: 80 } };
    expect(lines(project([drawing([ring, word('#0f172a', 'W', { x: 300, y: 110 })])], midnight))).toEqual([]);
    const band = { tag: 'line', attrs: { x1: 0, y1: 250, x2: 1000, y2: 250, stroke: '#f8fafc', strokeWidth: 100 } };
    expect(lines(project([drawing([band, word('#0f172a', 'W', { x: 400, y: 260 })])], midnight))).toEqual([]);
    const framed = { tag: 'rect', attrs: { x: 100, y: 100, width: 200, height: 200, fill: '#0b1220', stroke: '#f8fafc', strokeWidth: 80 } };
    expect(lines(project([drawing([framed, word('#0f172a', 'W', { x: 200, y: 80 })])], midnight))).toEqual([]);
    const odd = { tag: 'polygon', attrs: { points: '0,0 300,0 300,200 0,200 5', fill: '#ffffff' } };
    expect(lines(project([drawing([odd, word('#0f172a', 'W', { x: 100, y: 100 })])], midnight))).toEqual([]);
  });

  it('skips the pie slice and a word in the reach of an arc, and a path that cannot be read', () => {
    const pie = { tag: 'path', attrs: { d: 'M200 200 L174 347.7 A150 150 0 1 1 226 347.7 Z', fill: 'tone:light' } };
    expect(lines(project([drawing([pie, word('tone:dark', 'Slice', { x: 200, y: 110 })])], midnight))).toEqual([]);
    expect(bare([{ tag: 'path', attrs: { d: 'M0 0 Q', fill: '#ffffff' } }])).toEqual([]);
    expect(bare([{ tag: 'path', attrs: { d: 'M0 0 L100 0 L100 100 Z', transform: 'scale(9)', fill: '#ffffff' } }])).toEqual([]);
    expect(bare([{ tag: 'path', attrs: { d: 'M0 0 a5 5 0 0 1' } }])).toEqual([]);
  });

  it('keeps the reach of an arc small: a word clear of the person icons of the hiring steps is judged on the stage', () => {
    const person = { tag: 'path', attrs: { d: 'M116 255v-7a32 32 0 0 1 32-32h32a32 32 0 0 1 32 32v7z', fill: '#475569' } };
    expect(bare([person], '#0f172a', { x: 490, y: 386 })).toHaveLength(1);
    expect(bare([person], '#0f172a', { x: 150, y: 240 })).toEqual([]);
  });

  it('scales arc radii up as SVG does: tiny radii reach far, covering the word', () => {
    const arc = { tag: 'path', attrs: { d: 'M100 400 a1 10 0 0 1 100 0 Z', fill: '#ffffff' } };
    expect(lines(project([drawing([arc, word('#0f172a', 'W', { x: 150, y: 100 })])], midnight))).toEqual([]);
  });

  it('adds the control points that S and T imply, so a smooth chain stays covered, and skips far words', () => {
    const smooth = { tag: 'path', attrs: { d: 'M0 100 C0 0 100 0 100 100 S200 200 200 100', fill: '#ffffff' } };
    expect(bare([smooth], '#0f172a', { x: 150, y: 195 })).toEqual([]);
    expect(bare([smooth])).toHaveLength(1);
    const wave = { tag: 'path', attrs: { d: 'M0 100 Q50 0 100 100 T200 100 T300 100 T400 100', fill: '#ffffff' } };
    expect(bare([wave], '#0f172a', { x: 350, y: 190 })).toEqual([]);
    expect(bare([wave])).toHaveLength(1);
  });

  it('judges a straight path by the box of its numbers, and a word beyond it as bare', () => {
    const shape = { tag: 'path', attrs: { d: 'M0 0 L100 0 L100 100 L0 100 Z', fill: '#ffffff' } };
    expect(bare([shape])).toHaveLength(1);
    expect(bare([shape], '#0f172a', { x: 50, y: 50 })).toEqual([]);
  });

  it('skips words with a stroke, outside the frame, translucent, moved or faded, and a drawing not fully drawn', () => {
    const one = (extra: Record<string, unknown>) => lines(project([drawing([word('#0f172a', 'W', { x: 10, y: 40 }, extra)])], midnight));
    expect(one({})).toHaveLength(1);
    for (const extra of [{ stroke: '#ffffff' }, { opacity: 0.5 }, { fillOpacity: 0.5 }, { transform: 'rotate(5)' }]) expect(one(extra)).toEqual([]);
    expect(lines(project([drawing([word('#0f172a', 'Away', { x: 5000, y: 40 })])], midnight))).toEqual([]);
    expect(lines(project([drawing([{ tag: 'g', attrs: { opacity: 0.5 }, children: [word('#0f172a')] }])], midnight))).toEqual([]);
    expect(lines(project([drawing([word('#0f172a')])], midnight, { scene: { ...BOX, draw: 0.5 } as typeof BOX }))).toEqual([]);
    expect(lines(project([drawing([word('#0f172a')])], midnight, { scene: { ...BOX, opacity: 0.9 } }))).toEqual([]);
  });
});

describe('what Stage draws behind the drawing', () => {
  const tinted = (element: Partial<Element>, fill: string, states: Record<string, typeof BOX> = { backdrop: FRAME }) =>
    lines(project([{ id: 'backdrop', content: { kind: 'plate' }, ...element } as Element, drawing([word(fill)])], midnight, states));

  it('blends a plate or group tint over the stage: dark words still fault, light words show', () => {
    const fill = { fill: { tone: 'primary' as const, strength: 0.15 } };
    expect(tinted({ look: fill }, '#0f172a')).toHaveLength(1);
    expect(tinted({ look: fill }, '#f8fafc')).toEqual([]);
    expect(tinted({ content: { kind: 'group' }, tone: 'neutral' } as Partial<Element>, '#0f172a')).toHaveLength(1);
    expect(tinted({ content: { kind: 'lane' } } as Partial<Element>, '#0f172a')).toHaveLength(1);
  });

  it('treats a group without paper and without a fill as clear (Stage draws it transparent), also on Daylight', () => {
    const paperless = { content: { kind: 'group' }, tone: 'accent', look: { surface: 'none' } } as Partial<Element>;
    const daylight = { palette: {}, background: '#f8fafc' };
    const faults = (fill: string) => lines(project([{ id: 'backdrop', ...paperless } as Element, drawing([word(fill)])], daylight, { backdrop: FRAME }));
    expect(faults('#f8fafc')).toHaveLength(1);
    expect(faults('#0f172a')).toEqual([]);
  });

  it('skips a tint whose colour is not a plain hex, such as a palette entry "white"', () => {
    const panel = { id: 'backdrop', content: { kind: 'group' }, look: { fill: { tone: 'surface' as const, strength: 1 } } } as Element;
    expect(lines(project([panel, drawing([word('#0f172a')])], { palette: { surface: 'white' }, background: '#0b1220' }, { backdrop: FRAME }))).toEqual([]);
  });

  it('judges a strong fill by its blended colour, and skips paper, a chip, two tints and a group with no tone', () => {
    expect(tinted({ look: { fill: { tone: 'warning', strength: 1 } } }, '#0f172a')).toEqual([]);
    expect(tinted({ look: { fill: { tone: 'warning', strength: 1 } } }, '#d97706')).toHaveLength(1);
    expect(tinted({}, '#0f172a')).toEqual([]);
    expect(tinted({ content: { kind: 'chip', text: 'x' }, look: { fill: { tone: 'primary', strength: 0.1 } } } as Partial<Element>, '#0f172a')).toEqual([]);
    expect(tinted({ content: { kind: 'group' } } as Partial<Element>, '#0f172a')).toEqual([]);
    expect(tinted({ content: { kind: 'group' }, tone: 'accent', look: { fill: { tone: 'surface' as const, strength: 1 } } } as Partial<Element>, '#0f172a')).toEqual([]);
    const two = project([{ id: 'one', content: { kind: 'plate' }, look: { fill: { tone: 'primary', strength: 0.1 } } } as Element, { id: 'two', content: { kind: 'plate' }, look: { fill: { tone: 'accent', strength: 0.1 } } } as Element, drawing([word('#0f172a')])], midnight, { one: FRAME, two: FRAME });
    expect(lines(two)).toEqual([]);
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
