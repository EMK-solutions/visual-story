import { describe, expect, it } from 'vitest';
import { drawingContrastFaults } from '../drawing-contrast';
import { drawingContentSchema } from '../drawing';
import { drawingToneColour } from '../theme';
import { designFaults } from '../free/design-faults';
import { THEME_PRESETS, withThemePreset } from '../theme-presets';
import type { Element, Project } from '../types';

const drawing = (parts: unknown[], extra: Partial<Element> = {}): Element => ({ id: 'scene', content: { kind: 'drawing', width: 1000, height: 500, parts }, ...extra }) as Element;
const word = (fill: string | undefined, text = 'Manager', at = { x: 10, y: 40 }) => ({ tag: 'text', attrs: { ...at, fontSize: 60, ...(fill ? { fill } : {}) }, text });
const rect = (fill: string | undefined, extra: Record<string, unknown> = {}) => ({ tag: 'rect', attrs: { x: 0, y: 0, width: 200, height: 100, ...(fill ? { fill } : {}), ...extra } });

const project = (elements: Element[], theme?: Project['theme']): Project =>
  ({ story: { elements, snapshots: [] }, frame: { designWidth: 1920, designHeight: 1080 }, ...(theme ? { theme } : {}) }) as unknown as Project;
const midnight = { palette: {}, background: '#0b1220' };
const lines = (p: Project) => drawingContrastFaults(p).map(({ line }) => line);

describe('theme colours of a drawing', () => {
  it('are the near-white, the near-black and the stage of the theme', () => {
    for (const preset of Object.values(THEME_PRESETS)) {
      expect(drawingToneColour('light', preset.palette, preset.background)).toBe(preset.palette.surface);
      expect(drawingToneColour('dark', preset.palette, preset.background)).toBe(preset.palette.ink);
      expect(drawingToneColour('stage', preset.palette, preset.background)).toBe(preset.background);
    }
  });

  it('are the default theme when the palette leaves a role out; ink and the roles are unchanged', () => {
    expect(drawingToneColour('light', {}, '#0b1220')).toBe('#f8fafc');
    expect(drawingToneColour('dark', {}, '#0b1220')).toBe('#0f172a');
    expect(drawingToneColour('ink', {}, '#0b1220')).toBe('#0f172a');
    expect(drawingToneColour('warning', { warning: '#123456' }, '#0b1220')).toBe('#123456');
  });

  it('differ per theme: Midnight and Daylight', () => {
    const midnightLight = drawingToneColour('stage', THEME_PRESETS.midnight.palette, THEME_PRESETS.midnight.background);
    const daylightLight = drawingToneColour('stage', THEME_PRESETS.daylight.palette, THEME_PRESETS.daylight.background);
    expect([midnightLight, daylightLight]).toEqual(['#0b1220', '#f8fafc']);
  });

  it('are valid colours of a drawing, in fills and in gradient stops', () => {
    const content = { kind: 'drawing', width: 10, height: 10, gradients: [{ id: 'g', kind: 'linear', stops: [{ offset: 0, color: 'tone:light' }, { offset: 1, color: 'tone:stage' }] }], parts: [{ tag: 'rect', attrs: { x: 0, y: 0, width: 5, height: 5, fill: 'tone:dark', stroke: 'url(#g)' } }] };
    expect(drawingContentSchema.safeParse(content).success).toBe(true);
    expect(drawingContentSchema.safeParse({ ...content, parts: [{ tag: 'rect', attrs: { fill: 'tone:other' } }] }).success).toBe(false);
  });
});

describe('drawingContrastFaults on the stage', () => {
  it('names dark words on the dark stage, as one line for the drawing with its words', () => {
    const faults = lines(project([drawing([word('#0f172a'), word('#1e293b', 'Candidate', { x: 10, y: 90 })])], midnight));
    expect(faults).toHaveLength(1);
    expect(faults[0]).toMatch(/^scene: in the drawing, the words "Manager", "Candidate" hardly show on the stage \(contrast 1\.\d\d\); use tone:light or tone:dark, a colour that shows on the stage$/);
    expect(drawingContrastFaults(project([drawing([word('#0f172a')])], midnight))[0]?.id).toBe('scene');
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
  });

  it('is the Daylight run: #0f172a shows, #f8fafc does not', () => {
    const daylight = withThemePreset(project([drawing([word('#0f172a')])]), 'daylight');
    expect(lines(daylight)).toEqual([]);
    expect(lines(withThemePreset(project([drawing([word('#f8fafc')])]), 'daylight'))).toHaveLength(1);
  });

  it('finds words nested in groups, and those that take the fill of their group or SVG black', () => {
    const group = { tag: 'g', attrs: { fill: '#0f172a' }, children: [{ tag: 'g', children: [{ tag: 'text', attrs: { x: 1, y: 1 }, text: 'Deep' }] }] };
    expect(lines(project([drawing([group])], midnight))[0]).toContain('"Deep"');
    expect(lines(project([drawing([word(undefined)])], midnight))).toHaveLength(1);
  });

  it('shows the contrast with two decimals', () => {
    const faults = lines(project([drawing([word('#3a4658')])], midnight));
    expect(faults[0]).toMatch(/contrast [12]\.\d\d\)/);
  });

  it('finds nothing in a drawing without words, with a gradient or a plain hex it cannot judge', () => {
    expect(lines(project([drawing([rect('#000000')])], midnight))).toEqual([]);
    expect(lines(project([drawing([word('url(#sky)')])], midnight))).toEqual([]);
    expect(lines(project([drawing([word('#0f172acc')])], midnight))).toEqual([]);
  });

  it('does not judge a drawing on the paper of a panel unless a shape lies under the word', () => {
    const card: Element = { id: 'card', content: { kind: 'card', titleId: 't' } } as Element;
    expect(lines(project([card, drawing([word('#0f172a')], { parentId: 'card' })], midnight))).toEqual([]);
    expect(lines(project([card, drawing([rect('#0f172a'), word('#0f172a')], { parentId: 'card' })], midnight))).toHaveLength(1);
    const bare: Element = { ...card, look: { surface: 'none' } };
    expect(lines(project([bare, drawing([word('#0f172a')], { parentId: 'card' })], midnight))).toHaveLength(1);
  });
});

describe('drawingContrastFaults on a shape', () => {
  it('judges a word against the last filled shape under its anchor, not against the stage', () => {
    // light words on a light shape on the dark stage: the shape is the ground
    const faults = lines(project([drawing([rect('tone:light'), word('tone:light')])], midnight));
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('hardly show on the shape behind them');
    expect(faults[0]).toContain('use a colour that shows on the shape behind them');
    // dark words on that light shape show, though they would not on the stage
    expect(lines(project([drawing([rect('tone:light'), word('tone:dark')])], midnight))).toEqual([]);
  });

  it('white words on a warning badge pass; the warehouse door ink on its own light page is judged as it is drawn', () => {
    expect(lines(project([drawing([rect('tone:warning'), word('tone:light')])], { palette: { warning: '#b45309' }, background: '#0b1220' }))).toEqual([]);
    expect(lines(project([drawing([rect('tone:ink'), word('tone:ink')])], midnight))).toHaveLength(1);
  });

  it('takes the shape drawn last before the word, and ignores one drawn after it or elsewhere', () => {
    const faults = lines(project([drawing([rect('tone:dark'), rect('tone:light'), word('tone:dark')])], midnight));
    expect(faults).toEqual([]);
    expect(lines(project([drawing([word('tone:light'), rect('tone:light')])], midnight))).toEqual([]);
    expect(lines(project([drawing([rect('tone:light', { x: 500 }), word('tone:light')])], midnight))).toEqual([]);
  });

  it('knows circles, ellipses, polygons and paths by their boxes', () => {
    const on = (shape: unknown) => lines(project([drawing([shape, word('#f8fafc', 'On', { x: 50, y: 50 })])], midnight));
    const fill = { fill: '#ffffff' };
    expect(on({ tag: 'circle', attrs: { cx: 50, cy: 50, r: 40, ...fill } })).toHaveLength(1);
    expect(on({ tag: 'ellipse', attrs: { cx: 50, cy: 50, rx: 40, ry: 30, ...fill } })).toHaveLength(1);
    expect(on({ tag: 'polygon', attrs: { points: '0,0 100,0 100,100 0,100', ...fill } })).toHaveLength(1);
    expect(on({ tag: 'path', attrs: { d: 'M0 0 L100 0 L100 100 L0 100 Z', ...fill } })).toHaveLength(1);
    expect(on({ tag: 'path', attrs: { d: 'M0 0 h100 v100 h-100 z', ...fill } })).toHaveLength(1);
    expect(on({ tag: 'circle', attrs: { cx: 400, cy: 400, r: 40, ...fill } })).toEqual([]);
  });

  it('skips shapes that are no ground: unfilled, nearly clear, moved; and words on a gradient', () => {
    expect(lines(project([drawing([rect('none'), word('tone:light')])], midnight))).toEqual([]);
    expect(lines(project([drawing([rect('tone:light', { fillOpacity: 0.3 }), word('tone:light')])], midnight))).toEqual([]);
    expect(lines(project([drawing([rect('tone:light', { transform: 'translate(900 0)' }), word('tone:light')])], midnight))).toEqual([]);
    expect(lines(project([drawing([rect('url(#sky)'), word('tone:light')])], midnight))).toEqual([]);
  });

  it('lists the stage words and the shape words of one drawing in one line', () => {
    const faults = lines(project([drawing([rect('tone:light'), word('tone:light', 'On shape'), word('tone:dark', 'On stage', { x: 600, y: 300 })])], midnight));
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('"On shape" hardly show on the shape');
    expect(faults[0]).toContain('"On stage" hardly show on the stage');
  });
});

describe('designFaults with drawing words', () => {
  it('carries the contrast fault of a drawing a key picture shows', () => {
    const base = project([drawing([word('#0f172a')])], midnight);
    const snapshot = { id: 'p1', title: 'P1', kind: 'key', camera: { x: 0, y: 0, width: 1920, height: 1080 }, states: { scene: { x: 100, y: 100, width: 1600, height: 800, opacity: 1 } } };
    const withPicture = { ...base, story: { ...base.story, snapshots: [snapshot] } } as unknown as Project;
    expect(designFaults(withPicture).join(' ')).toContain('hardly show on the stage');
    expect(designFaults(base)).toEqual([]);
  });
});
