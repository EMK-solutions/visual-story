import { readFile } from 'node:fs/promises';
import { DESIGN_LIMITS, assembleFreeStory, type Staging } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { frameOfShape, type StoryLayout, type StoryShape } from '@/lib/story-format';
import { layoutParts, PLAIN_LAYOUT_TEXTS, pictureSizes, readLayoutTexts, type LayoutPart } from '../guide-layouts';
import { overlayGuide } from '../guide-overlay';
import { KEY_FRAMES_GUIDE_PATH, loadKeyFramesGuide } from '../key-frames-guide';
import { DEFAULT_GUIDE_SETTINGS } from '../mixed-guide';
import { loadV3Guide, V3_GUIDE_PATH } from '../v3-guide';

const CONTENT: Staging = { kind: 'content' };
const SPEAKER: Staging = { kind: 'speaker' };
const besideOf = (share?: 60 | 70, side: 'left' | 'right' = 'left'): Staging => ({ kind: 'beside', side, ...(share === undefined ? {} : { share }) });
const stackedOf = (share?: 50 | 60, speaker: 'top' | 'bottom' = 'bottom'): Staging => ({ kind: 'stacked', speaker, ...(share === undefined ? {} : { share }) });

/** One scene of one segment per layout. */
const layoutOf = (shape: StoryShape, ...stagings: Staging[]): StoryLayout => ({ shape, scenes: stagings.map((staging, index) => ({ first: index + 1, last: index + 1, staging })) });

const WIDE = layoutOf('16:9', besideOf(), CONTENT);
const TALL = layoutOf('9:16', stackedOf());

const LOADERS = [
  ['the v3 guide', loadV3Guide, 'animated'],
  ['the storyboard guide', loadKeyFramesGuide, 'key-frames'],
] as const;

describe('pictureSizes', () => {
  it.each([
    ['16:9', CONTENT, 1920, 1080],
    ['16:9', { kind: 'over', corner: 'bottom-left' }, 1920, 1080],
    ['16:9', besideOf(), 1152, 1080],
    ['16:9', besideOf(60), 1152, 1080],
    ['16:9', besideOf(70, 'right'), 1344, 1080],
    ['9:16', CONTENT, 1080, 1920],
    ['9:16', { kind: 'over', corner: 'bottom-right' }, 1080, 1920],
    ['9:16', stackedOf(), 1080, 960],
    ['9:16', stackedOf(60, 'top'), 1080, 1152],
  ] as Array<[StoryShape, Staging, number, number]>)('in %s with %j is %i × %i', (shape, staging, width, height) => {
    expect(pictureSizes(layoutOf(shape, staging))).toEqual([{ width, height }]);
  });

  it('names one size once, in the order they are first shown', () => {
    expect(pictureSizes(layoutOf('16:9', besideOf(60, 'right'), CONTENT, besideOf(), { kind: 'over', corner: 'bottom-left' }, besideOf(70)))).toEqual([
      { width: 1152, height: 1080 },
      { width: 1920, height: 1080 },
      { width: 1344, height: 1080 },
    ]);
  });

  it('has none for a speaker alone, and the whole picture for a layout without scenes', () => {
    expect(pictureSizes(layoutOf('16:9', SPEAKER))).toEqual([]);
    expect(pictureSizes(layoutOf('16:9', SPEAKER, besideOf()))).toEqual([{ width: 1152, height: 1080 }]);
    expect(pictureSizes({ shape: '9:16', scenes: [] })).toEqual([{ width: 1080, height: 1920 }]);
  });
});

const CAMERA =
  "A snapshot may have a `camera` `{ \"x\", \"y\", \"width\", \"height\" }` in world units, in the shape of its own picture; without one it shows the picture's size from `0 0`. A camera as wide as the picture shows things at full size; one half as wide shows them twice as large.";
const ROOM = 'A rule of thumb at full size: the view less a margin of 80 on every side is split by the grid, 40 between tracks; a title row is 110 high, so under it `main` starts at y 230.';
const frameText = (output: string): string =>
  `The output of this story is **${output} units**. **Each picture has its own size**, given per scene in the request under *Layouts*: beside, above or below a speaker it is smaller than the output, and you lay out only that picture. The world is larger than the picture and has no limits.`;

describe('readLayoutTexts', () => {
  it('says the plain words without a layout, none with a line break', async () => {
    expect(await readLayoutTexts(undefined, 'key-frames')).toBe(PLAIN_LAYOUT_TEXTS);
    expect(PLAIN_LAYOUT_TEXTS.layouts).toBe('');
    for (const text of Object.values(PLAIN_LAYOUT_TEXTS)) expect(text).not.toMatch(/[\r\n]/);
  });

  it('writes beside with whole pictures in 16:9 word for word', async () => {
    expect(await readLayoutTexts(WIDE, 'key-frames')).toMatchObject({
      frame: frameText('16:9, 1920 × 1080'),
      camera: CAMERA,
      room: `${ROOM} In a picture of 1152 × 1080 that main is 992 × 770, and 3 cells in a row are 304 wide each. In a picture of 1920 × 1080 that main is 1760 × 770, and 4 cells in a row are 410 wide each.`,
      cameraShape: "its picture's",
    });
  });

  it('writes stacked in 9:16 word for word, without 16:9', async () => {
    const texts = await readLayoutTexts(TALL, 'key-frames');
    expect(texts).toMatchObject({
      frame: frameText('9:16, 1080 × 1920'),
      camera: CAMERA,
      room: `${ROOM} In a picture of 1080 × 960 that main is 920 × 650, and 3 cells in a row are 280 wide each.`,
      cameraShape: "its picture's",
    });
    expect(Object.values(texts).join('\n')).not.toContain('16:9');
  });

  it('leaves the sentence per size out when no picture is drawn', async () => {
    expect((await readLayoutTexts(layoutOf('9:16', SPEAKER), 'key-frames')).room).toBe(ROOM);
  });
});

describe('the section of a story', () => {
  const OVER: Staging = { kind: 'over', corner: 'bottom-left' };
  const HEADINGS: Readonly<Record<LayoutPart, string>> = { beside: '### Beside a speaker', stacked: '### Above or below a speaker', vertical: '### A whole tall picture', over: '### A speaker over the picture', changes: '### When the layout changes' };
  const CASES: Array<[string, StoryLayout, LayoutPart[]]> = [
    ['beside in 16:9', layoutOf('16:9', besideOf()), ['beside']],
    ['beside and whole pictures in 16:9', WIDE, ['beside', 'changes']],
    ['beside left and right with one share', layoutOf('16:9', besideOf(60, 'left'), besideOf(undefined, 'right')), ['beside']],
    ['beside with two shares', layoutOf('16:9', besideOf(60), besideOf(70)), ['beside', 'changes']],
    ['stacked and a speaker, then stacked', layoutOf('9:16', stackedOf(), SPEAKER, stackedOf(50, 'top')), ['stacked']],
    ['whole pictures and over in 9:16', layoutOf('9:16', CONTENT, OVER), ['vertical', 'over']],
    ['over and whole pictures in 16:9', layoutOf('16:9', OVER, CONTENT), ['over']],
    ['over in 16:9', layoutOf('16:9', OVER), ['over']],
    ['over and a speaker in 16:9', layoutOf('16:9', OVER, SPEAKER), ['over']],
    ['beside and over', layoutOf('16:9', besideOf(), OVER), ['beside', 'over', 'changes']],
    ['beside, whole pictures and over', layoutOf('16:9', besideOf(), CONTENT, OVER), ['beside', 'over', 'changes']],
    ['stacked and over', layoutOf('9:16', stackedOf(), OVER), ['stacked', 'over', 'changes']],
    ['stacked, whole pictures and over', layoutOf('9:16', stackedOf(), CONTENT, OVER), ['stacked', 'vertical', 'over', 'changes']],
    ['whole pictures in 16:9', layoutOf('16:9', CONTENT), []],
    ['a speaker and beside', layoutOf('16:9', SPEAKER, besideOf()), ['beside']],
    ['stacked in 9:16', TALL, ['stacked']],
    ['stacked and a speaker', layoutOf('9:16', stackedOf(), SPEAKER), ['stacked']],
    ['whole pictures in 9:16', layoutOf('9:16', CONTENT), ['vertical']],
    ['over in 9:16', layoutOf('9:16', OVER), ['over']],
    ['whole pictures, then stacked, in 9:16', layoutOf('9:16', CONTENT, stackedOf()), ['stacked', 'vertical', 'changes']],
    ['9:16 without scenes', { shape: '9:16', scenes: [] }, ['vertical']],
  ];

  it.each(CASES)('of %s has its parts, in order', async (_name, layout, parts) => {
    expect(layoutParts(layout)).toEqual(parts);
    const { layouts } = await readLayoutTexts(layout, 'key-frames');
    if (parts.length === 0) {
      expect(layouts).toBe('');
      return;
    }
    expect(layouts.startsWith('## The layouts of this story\n\nThe request names the layout of each scene')).toBe(true);
    expect(layouts).toMatch(/[^\n]\n\n$/);
    expect(layouts).not.toMatch(/\r|\n{3}/);
    expect([...layouts.matchAll(/^### .+$/gm)].map(([heading]) => heading)).toEqual(parts.map((part) => HEADINGS[part]));
  });

  it.each([
    ['16:9', 'key-frames', WIDE, 'three steps:'],
    ['16:9', 'animated', WIDE, 'three steps:'],
    ['9:16', 'key-frames', layoutOf('9:16', stackedOf(), CONTENT), 'three steps under it:'],
    ['9:16', 'animated', layoutOf('9:16', stackedOf(), CONTENT), 'three steps under it:'],
  ] as const)('has the rule of the mode as its last one on changes, and the example of the shape: %s, %s', async (_shape, mode, layout, example) => {
    const { layouts } = await readLayoutTexts(layout, mode);
    const changes = layouts.slice(layouts.indexOf('### When the layout changes'));
    const rules = changes.split('\n').filter((line) => line.startsWith('- '));
    expect(rules).toHaveLength(5);
    expect(rules.at(-1)).toContain(mode === 'key-frames' ? '**The hint into the new layout says what your elements do**' : '**Give the move into the new layout 1.2 s or more:**');
    expect(changes).toMatch(/\n- \*\*A change of layout is no camera move\.\*\* [^\n]+\n- \*\*[^\n]+\n\nHere a figure leads/);
    expect(changes).toContain(example);
    expect(changes.match(/```json/g)).toHaveLength(1);
  });

  it('has the room and the example of the shape for a speaker over the picture', async () => {
    const wide = (await readLayoutTexts(layoutOf('16:9', OVER), 'key-frames')).layouts;
    const tall = (await readLayoutTexts(layoutOf('9:16', OVER), 'key-frames')).layouts;
    expect(wide).toMatch(/Only a picture at rest is checked\.\n\nThe room beside the speaker is about 1200 × 770/);
    expect(tall).toMatch(/Only a picture at rest is checked\.\n\nThe room above the speaker is about 920 × 930/);
    for (const [text, other] of [[wide, 'The room above the speaker'], [tall, 'The room beside the speaker is']] as const) {
      expect(text).not.toContain(other);
      expect(text.match(/```json/g)).toHaveLength(1);
    }
  });

  it.each([
    ['16:9', 'key-frames', besideOf()],
    ['16:9', 'animated', besideOf()],
    ['9:16', 'key-frames', stackedOf()],
    ['9:16', 'animated', stackedOf()],
  ] as const)('has no example of a whole picture on changes when no scene is one: %s, %s', async (shape, mode, staging) => {
    const changesOf = async (...stagings: Staging[]): Promise<string> => {
      const { layouts } = await readLayoutTexts(layoutOf(shape, ...stagings), mode);
      return layouts.slice(layouts.indexOf('### When the layout changes')).trimEnd();
    };
    const [without, withWhole] = [await changesOf(staging, OVER), await changesOf(staging, CONTENT, OVER)];
    expect(without).not.toContain('```json');
    expect(without.split('\n').at(-1)).toContain(mode === 'key-frames' ? '**The hint into the new layout says what your elements do**' : '**Give the move into the new layout 1.2 s or more:**');
    expect(withWhole.startsWith(`${without}\n\nHere a figure leads`)).toBe(true);
  });

  it.each(LOADERS)('stands in %s after the advice, before the author, who stands before the checks', async (_name, load, mode) => {
    const { layouts } = await readLayoutTexts(TALL, mode);
    const text = await load({ ...DEFAULT_GUIDE_SETTINGS, author: 'Our logo is never animated.' }, TALL);
    const at = ['## What makes it good', layouts, '## From the author', '## Checks'].map((part) => text.lastIndexOf(part));
    expect(at[0]).toBeGreaterThan(0);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(text).toContain(`${layouts}## From the author`);
    expect(await load(DEFAULT_GUIDE_SETTINGS, TALL)).toContain(`${layouts}## Checks`);
    expect(await load(DEFAULT_GUIDE_SETTINGS)).not.toContain('## The layouts of this story');
  });
});

describe('the room under a title', () => {
  const ROWS: Array<[StoryShape, Staging, string, number]> = [
    ['16:9', CONTENT, '1760 × 770', 410],
    ['16:9', besideOf(60), '992 × 770', 304],
    ['16:9', besideOf(70), '1184 × 770', 368],
    ['9:16', stackedOf(50), '920 × 650', 280],
    ['9:16', stackedOf(60), '920 × 842', 280],
    ['9:16', CONTENT, '920 × 1610', 280],
  ];

  it.each(ROWS)('in %s with %j is %s, with cells %i wide, in the words and in the engine', async (shape, staging, main, cellWidth) => {
    const cells = shape === '16:9' && staging.kind === 'content' ? 4 : 3;
    expect((await readLayoutTexts(layoutOf(shape, staging), 'key-frames')).room).toContain(`that main is ${main}, and ${cells} cells in a row are ${cellWidth} wide each.`);

    const ids = Array.from({ length: cells }, (_, index) => `c${index + 1}`);
    const answer = {
      title: 'Room',
      elements: [{ id: 'title', content: { kind: 'text', text: 'Room', style: 'title' } }, ...ids.map((id) => ({ id, content: { kind: 'shape', shape: 'rect' } }))],
      snapshots: [{ id: 'p1', title: 'Room', kind: 'key', staging, areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { arrange: 'row', ids, fit: 'fill' } } }],
      transitions: [],
      scenes: [{ id: 'one', title: 'One', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
    };
    const { project } = assembleFreeStory(answer, [{ id: 's1', text: 'Room.' }], 'room', { frame: frameOfShape(shape) });
    const states = project?.story.snapshots[0]?.states ?? {};
    const [width, height] = main.split(' × ').map(Number) as [number, number];
    ids.forEach((id, index) => {
      const box = states[id];
      expect(box?.width).toBeCloseTo((width - 40 * (cells - 1)) / cells, 6);
      expect(Math.round(box?.width ?? 0)).toBe(cellWidth);
      expect(box?.height).toBeCloseTo(height, 6);
      expect(box?.x).toBeCloseTo(80 + index * ((box?.width ?? 0) + 40), 6);
      expect(box?.y).toBeCloseTo(230, 6);
    });
  });
});

describe('the guides with a layout', () => {
  it('have each slot once in their source, inside one line', async () => {
    const [core, overlay] = await Promise.all([readFile(V3_GUIDE_PATH, 'utf8'), readFile(KEY_FRAMES_GUIDE_PATH, 'utf8')]);
    for (const source of [core, overlayGuide(core, overlay)]) {
      for (const slot of ['{{FRAME}}', '{{CAMERA}}', '{{ROOM}}', '{{CAMERA_SHAPE}}', '{{LAYOUTS}}']) expect(source.split(slot), slot).toHaveLength(2);
      expect(source).toMatch(/^\{\{LAYOUTS\}\}\{\{AUTHOR\}\}## Checks\r?$/m);
    }
  });

  it.each(LOADERS)('%s says what holds for the layout, with no slot left', async (_name, load) => {
    const text = await load(DEFAULT_GUIDE_SETTINGS, WIDE);
    expect(text).not.toMatch(/\{\{[A-Z_]+\}\}/);
    const { frame, camera, room } = await readLayoutTexts(WIDE, 'key-frames');
    for (const part of [`- ${frame}`, `- ${camera}`, room, "- a camera of another shape than its picture's;"]) expect(text).toContain(part);
    for (const plain of [PLAIN_LAYOUT_TEXTS.frame, PLAIN_LAYOUT_TEXTS.camera, PLAIN_LAYOUT_TEXTS.room]) expect(text).not.toContain(plain);
  });

  it('the storyboard guide lets an icon on a panel be as small as the checks do, where it said 120 before', async () => {
    const line = (text: string): string | undefined => text.split('\n').find((each) => each.startsWith('- **Large enough to read'));
    expect(line(await loadKeyFramesGuide(DEFAULT_GUIDE_SETTINGS, WIDE))).toContain(`an icon 120 across (on a panel at least ${DESIGN_LIMITS.iconSize}), a figure`);
    expect(line(await loadKeyFramesGuide(DEFAULT_GUIDE_SETTINGS))).toContain('an icon at least 120 across, a figure');
  });

  it.each(LOADERS)('%s of a 9:16 story has 16:9 nowhere', async (_name, load) => {
    for (const layout of [TALL, layoutOf('9:16', { kind: 'over', corner: 'bottom-right' }), layoutOf('9:16', stackedOf(), CONTENT, { kind: 'over', corner: 'bottom-left' })]) expect(await load(DEFAULT_GUIDE_SETTINGS, layout)).not.toContain('16:9');
  });

  it.each(LOADERS)('%s is the same with undefined as without a layout', async (_name, load) => {
    const plain = await load(DEFAULT_GUIDE_SETTINGS);
    expect(await load(DEFAULT_GUIDE_SETTINGS, undefined)).toBe(plain);
    expect(plain).not.toMatch(/\{\{[A-Z_]+\}\}/);
    for (const part of [`- ${PLAIN_LAYOUT_TEXTS.frame}`, `- ${PLAIN_LAYOUT_TEXTS.camera}`, PLAIN_LAYOUT_TEXTS.room, '- a camera of another shape than 16:9;']) expect(plain).toContain(part);
  });
});
