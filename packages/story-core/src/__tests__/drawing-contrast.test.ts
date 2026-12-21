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
    const faults = lines(project([drawing([word('#0f172a'), word('#1e293b', 'Candidate', { x: 10, y: 400 })])], midnight));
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
    const group = { tag: 'g', attrs: { fill: '#0f172a', fontSize: 60 }, children: [{ tag: 'g', children: [{ tag: 'text', attrs: { x: 100, y: 100 }, text: 'Deep' }] }] };
    expect(lines(project([drawing([group])], midnight))[0]).toContain('"Deep"');
    expect(lines(project([drawing([word(undefined)])], midnight))).toHaveLength(1);
  });

  it('lists each word once, skips blank ones, and shows the contrast with two decimals', () => {
    const faults = lines(project([drawing([word('#3a4658', 'Twice'), word('#3a4658', 'Twice', { x: 10, y: 400 }), word('#3a4658', '  ')])], midnight));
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

describe('only the bare stage: nothing under the letters', () => {
  const under = (other: Element, at = FRAME) => lines(project([other, drawing([word('#0f172a')], { id: 'scene' })], midnight, { [other.id]: at }));

  it('skips a drawing on a plate, a card, a wider drawing, a text or its parent', () => {
    expect(under(plate)).toEqual([]);
    expect(under({ id: 'card', content: { kind: 'card', titleId: 't' } } as Element)).toEqual([]);
    expect(under({ id: 'board', content: { kind: 'drawing', width: 10, height: 10, parts: [] } } as Element)).toEqual([]);
    expect(under({ id: 'heading', content: { kind: 'text', text: 'Hiring', style: 'title' } } as Element)).toEqual([]);
    const child = project([{ id: 'card', content: { kind: 'card', titleId: 't' } } as Element, drawing([word('#0f172a')], { parentId: 'card' })], midnight, { card: FRAME, scene: { ...BOX, detached: true } as typeof BOX });
    expect(lines(child)).toEqual([]);
  });

  it('skips a tint too: a plate with a fill, a lane, a group with paper', () => {
    const tint = { id: 'tint', content: { kind: 'plate' }, look: { fill: { tone: 'primary', strength: 0.15 } } } as Element;
    expect(under(tint)).toEqual([]);
    expect(under({ id: 'lane', content: { kind: 'lane' } } as Element)).toEqual([]);
    expect(under({ id: 'panel', content: { kind: 'group' }, tone: 'neutral' } as Element)).toEqual([]);
  });

  it('keeps off the glow of another element: 40 px around its box', () => {
    // The letters of "Manager" end at x 582 on the frame; a box that starts 14 px beyond is inside the glow, one that starts 60 px beyond is not.
    const near = { x: 596, y: 130, width: 100, height: 100, opacity: 1 };
    expect(under(plate, near)).toEqual([]);
    expect(under(plate, { ...near, x: 670 })).toHaveLength(1);
    expect(under(plate, { ...near, x: 1750 })).toHaveLength(1);
  });

  it('skips a word that is off the frame', () => {
    expect(lines(project([drawing([word('#0f172a')])], midnight, { scene: { ...BOX, x: -300 } }))).toEqual([]);
  });
});

describe('only the bare stage: letters clear of every part of the drawing', () => {
  const light = { tag: 'rect', attrs: { x: 0, y: 0, width: 300, height: 100, fill: '#f8fafc' } };
  const on = (shapes: unknown[], text: unknown) => lines(project([drawing([...shapes, text])], midnight));

  it('skips a word over a shape, whatever it is, and judges one clear of it', () => {
    expect(on([light], word('#0f172a', 'On', { x: 100, y: 50 }))).toEqual([]);
    expect(on([light], word('#0f172a', 'Off', { x: 100, y: 450 }))).toHaveLength(1);
    expect(on([{ ...light, attrs: { ...light.attrs, fill: 'none', stroke: '#fff' } }], word('#0f172a', 'On', { x: 100, y: 50 }))).toEqual([]);
  });

  it('skips letters that only come near a shape: glyphs past the anchor, below the baseline', () => {
    expect(on([light], word('#0f172a', 'Manager', { x: 306, y: 60 }, { textAnchor: 'end' }))).toEqual([]);
    expect(on([light], word('#0f172a', 'Manager', { x: 150, y: 112 }, { textAnchor: 'middle', fontSize: 40 }))).toEqual([]);
  });

  it('counts a mitred corner as twice the stroke width (the chevron tip)', () => {
    const chevron = { tag: 'polyline', attrs: { points: '0,0 100,27 0,54', fill: 'none', stroke: '#f8fafc', strokeWidth: 40 } };
    expect(on([chevron], word('#0f172a', 'Tip', { x: 150, y: 27 }))).toEqual([]);
    expect(on([chevron], word('#0f172a', 'Far', { x: 500, y: 400 }))).toHaveLength(1);
  });

  it('counts other words and parts drawn after it', () => {
    const big = { tag: 'text', attrs: { x: 100, y: 400, fontSize: 400, fill: '#f8fafc' }, text: '8' };
    expect(on([big], word('#0f172a', 'Step', { x: 150, y: 250 }))).toEqual([]);
    expect(lines(project([drawing([word('#0f172a', 'Step', { x: 150, y: 250 }), big])], midnight))).toEqual([]);
    expect(lines(project([drawing([word('#0f172a', 'One'), word('#0f172a', 'Two', { x: 20, y: 60 })])], midnight))).toEqual([]);
  });

  it('skips a word with no font size, a drawing that is not fully drawn and one that is not opaque', () => {
    expect(on([], { tag: 'text', attrs: { x: 10, y: 40, fill: '#0f172a' }, text: 'Size' })).toEqual([]);
    expect(lines(project([drawing([word('#0f172a')])], midnight, { scene: { ...BOX, draw: 0.5 } as typeof BOX }))).toEqual([]);
    expect(lines(project([drawing([word('#0f172a')])], midnight, { scene: { ...BOX, opacity: 0.9 } }))).toEqual([]);
  });

  it('skips words with a stroke, translucent, moved or faded, and unreadable shapes anywhere', () => {
    const one = (extra: Record<string, unknown>) => lines(project([drawing([word('#0f172a', 'W', { x: 10, y: 40 }, extra)])], midnight));
    expect(one({})).toHaveLength(1);
    for (const extra of [{ stroke: '#ffffff' }, { opacity: 0.5 }, { fillOpacity: 0.5 }, { transform: 'rotate(5)' }]) expect(one(extra)).toEqual([]);
    expect(lines(project([drawing([{ tag: 'g', attrs: { opacity: 0.5 }, children: [word('#0f172a')] }])], midnight))).toEqual([]);
    expect(on([{ tag: 'path', attrs: { d: 'M0 0 Q', fill: '#ffffff' } }], word('#0f172a', 'W', { x: 10, y: 400 }))).toEqual([]);
  });

  it('judges the words of the hiring steps beside their icons: sized by the measurer, not by a guess', () => {
    const document = { tag: 'path', attrs: { d: 'M174 50h206l72 72v248H174z', fill: 'tone:primary', stroke: 'tone:primary', fillOpacity: 0.18, strokeWidth: 8 } };
    const details = { tag: 'path', attrs: { d: 'M380 50v72h72 M220 186h175 M220 232h175 M220 301h96', fill: 'none', stroke: 'tone:primary', strokeWidth: 9 } };
    const calendar = { tag: 'rect', attrs: { x: 585, y: 112, width: 211, height: 147, rx: 16, fill: 'none', stroke: 'tone:accent', strokeWidth: 8 } };
    const timing = word('tone:ink', 'Usually within a week', { x: 690, y: 318 }, { fontSize: 35, fontWeight: 700, textAnchor: 'middle' });
    expect(on([document, details, calendar], timing)).toHaveLength(1);
  });

  it('judges a word clear of the person icons of the hiring steps, arcs and all', () => {
    const person = { tag: 'path', attrs: { d: 'M116 255v-7a32 32 0 0 1 32-32h32a32 32 0 0 1 32 32v7z', fill: '#475569' } };
    expect(on([person], word('#0f172a', 'Half day', { x: 490, y: 386 }, { fontSize: 30 }))).toHaveLength(1);
    expect(on([{ tag: 'path', attrs: { d: 'M100 400 a1 10 0 0 1 100 0 Z', fill: '#fff' } }], word('#0f172a', 'W', { x: 150, y: 100 }))).toEqual([]);
  });

  it('judges the words under the person icons of the phone call (TT P6: the arcs reach no lower than the shoulders)', () => {
    const people = { tag: 'g', attrs: { fill: 'tone:primary' }, children: [
      { tag: 'circle', attrs: { cx: 190, cy: 152, r: 44 } },
      { tag: 'path', attrs: { d: 'M103 286v-18a59 59 0 0 1 59-59h56a59 59 0 0 1 59 59v18z' } },
      { tag: 'circle', attrs: { cx: 790, cy: 152, r: 44 } },
      { tag: 'path', attrs: { d: 'M703 286v-18a59 59 0 0 1 59-59h56a59 59 0 0 1 59 59v18z' } },
    ] };
    const manager = word('tone:ink', 'Manager', { x: 190, y: 348 }, { fontSize: 38, fontWeight: 700, textAnchor: 'middle' });
    const candidate = word('tone:ink', 'Candidate', { x: 790, y: 348 }, { fontSize: 38, fontWeight: 700, textAnchor: 'middle' });
    expect(on([people, manager], candidate)).toEqual([expect.stringContaining('"Manager", "Candidate"')]);
  });

  it('bounds an arc by the half of the circle it passes: a word inside the upper half sits on paint, clear of the lower half', () => {
    const lower = { tag: 'path', attrs: { d: 'M100 200 A100 100 0 0 0 300 200 Z', fill: '#ffffff' } };
    const upper = { tag: 'path', attrs: { d: 'M100 200 A100 100 0 0 1 300 200 Z', fill: '#ffffff' } };
    const inside = word('#0f172a', 'W', { x: 200, y: 150 }, { fontSize: 30 });
    expect(on([lower], inside)).toHaveLength(1);
    expect(on([upper], inside)).toEqual([]);
  });
});

describe('only the bare stage: where Stage puts the drawing', () => {
  /** The drawing rests in `BOX` (1600 x 800) and in P2 is 800 x 800: Stage stretches it, so its word "Hi" lies at x 96 to 347, y 34 to 222. A new fit would put it at y 267 to 360. */
  const stretched = (plateAt: { y: number }): Project => ({
    story: {
      elements: [drawing([word('#0f172a', 'Hi', { x: 10, y: 40 })]), plate],
      snapshots: [
        { id: 'p1', title: 'P1', kind: 'key', camera: { x: 0, y: 0, width: 1920, height: 1080 }, states: { scene: { ...BOX, opacity: 0.5 }, plate: { ...BOX, opacity: 0 } } },
        { id: 'p2', title: 'P2', kind: 'key', camera: { x: 0, y: 0, width: 1920, height: 1080 }, states: { scene: { ...BOX, width: 800 }, plate: { x: 100, width: 247, height: 100, opacity: 1, ...plateAt } } },
      ],
    },
    frame: { designWidth: 1920, designHeight: 1080 },
    theme: midnight,
  }) as unknown as Project;

  it('stretches the resting box to the picture\'s box instead of fitting the drawing anew', () => {
    expect(lines(stretched({ y: 300 }))).toHaveLength(1);
    expect(lines(stretched({ y: 40 }))).toEqual([]);
  });
});

describe('warnings for the theme meaning tones', () => {
  it('records a word in a meaning tone as a warning, never as a fault, with the contrast', () => {
    const p = project([drawing([word('tone:negative', '91%')])], { palette: { negative: '#be123c' }, background: '#0b1220' });
    expect(lines(p)).toEqual([]);
    expect(warnings(p)).toEqual([expect.stringMatching(/^scene: the words "91%" in tone:negative show at contrast \d\.\d\d on the stage$/)]);
  });

  it('keeps ink, light, dark, stage and hex as faults', () => {
    for (const fill of ['tone:ink', 'tone:dark', 'tone:stage', '#0f172a']) expect(lines(project([drawing([word(fill)])], midnight))).toHaveLength(1);
    expect(warnings(project([drawing([word('tone:ink')])], midnight))).toEqual([]);
  });

  it('records nothing for a meaning tone that shows', () => {
    expect(warnings(project([drawing([word('tone:positive')])], { palette: { positive: '#4ade80' }, background: '#0b1220' }))).toEqual([]);
  });
});

describe('designFaults with drawing words', () => {
  it('carries the faults of a drawing a key picture shows, and no warnings', () => {
    const p = project([drawing([word('#0f172a'), word('tone:negative', 'Red', { x: 10, y: 400 })])], { palette: { negative: '#be123c' }, background: '#0b1220' });
    const text = designFaults(p).join(' ');
    expect(text).toContain('hardly show on the stage');
    expect(text).not.toContain('Red');
  });
});
