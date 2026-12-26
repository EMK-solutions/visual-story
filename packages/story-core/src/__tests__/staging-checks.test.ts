import { describe, expect, it } from 'vitest';
import { areaFaults } from '../areas/checks';
import type { SnapshotArea } from '../areas/types';
import { drawingContrast } from '../drawing-contrast';
import { designFaults } from '../free/design-faults';
import { allFreeFaults } from '../free/faults';
import { bodyCutFaults, cameraShapeFaults, textOverlapFaults, twoLineFaults } from '../free/still-faults';
import { assembleFreeScene } from '../free/assemble';
import { keySnapshotIssues, offFrameConnectors } from '../lint';
import { motionIssues } from '../motion-lint';
import type { Staging } from '../staging/types';
import { DEMO_FRAME, SCHEMA_VERSION, VERTICAL_FRAME, type Camera, type Element, type ElementState, type Frame, type Project } from '../types';

const BESIDE: Staging = { kind: 'beside', side: 'left' };
const BESIDE_70: Staging = { kind: 'beside', side: 'right', share: 70 };
const STACKED: Staging = { kind: 'stacked', speaker: 'bottom' };
const STACKED_60: Staging = { kind: 'stacked', speaker: 'top', share: 60 };
const OVER: Staging = { kind: 'over', corner: 'bottom-left' };
const SPEAKER: Staging = { kind: 'speaker' };

const box = (x: number, y: number, width: number, height: number, extra: Partial<ElementState> = {}): ElementState => ({ x, y, width, height, opacity: 1, ...extra });
const text = (id: string, words = 'Plan', extra: Partial<Element> = {}): Element => ({ id, content: { kind: 'text', text: words, style: 'title', align: 'left' }, ...extra });
const icon = (id: string): Element => ({ id, content: { kind: 'icon', icon: 'lucide:star', shape: 'circle' } });
const card = (id: string): Element => ({ id, content: { kind: 'group' } });

interface Picture {
  id?: string;
  staging?: Staging;
  camera?: Camera;
  states?: Record<string, ElementState>;
  areas?: SnapshotArea[];
}

function story(elements: Element[], pictures: Picture[], frame: Frame = DEMO_FRAME): Project {
  const snapshots = pictures.map((picture, index) => ({ id: `p${index + 1}`, title: `P${index + 1}`, states: {}, ...picture }));
  return {
    schemaVersion: SCHEMA_VERSION,
    frame,
    speech: { segments: [{ id: 's', text: 'Words.', durationSeconds: 1 }] },
    story: {
      id: 'checks',
      elements,
      snapshots,
      sceneIds: ['main'],
      scenes: { main: { id: 'main', beats: snapshots.map(({ id }) => ({ id: `b-${id}`, snapshotId: id, speechSegmentId: 's' })) } },
      transitions: snapshots.slice(1).map(({ id }, index) => ({ id: `t${index + 1}`, fromSnapshotId: snapshots[index]!.id, toSnapshotId: id, durationSeconds: 1, ease: 'settle' as const })),
    },
  };
}

describe('the design checks measure a picture in its viewport', () => {
  const filling = { title: box(80, 80, 992, 110), a: box(191, 230, 770, 770) };

  it('finds no empty band in a picture that fills its viewport', () => {
    expect(designFaults(story([text('title'), icon('a')], [{ staging: BESIDE, states: filling }]))).toEqual([]);
    const flat = { title: box(80, 80, 920, 110), a: box(215, 230, 650, 650) };
    expect(designFaults(story([text('title'), icon('a')], [{ staging: STACKED, states: flat }], VERTICAL_FRAME))).toEqual([]);
    // The same boxes in the whole output leave its lower half empty.
    expect(designFaults(story([text('title'), icon('a')], [{ states: flat }], VERTICAL_FRAME)).join()).toContain('the bottom 54% of the frame is empty');
  });

  it('names what a picture fills: the frame, or the place the animation has in it', () => {
    const faults = (picture: Picture): string => designFaults(story([icon('a')], [picture])).join('\n');
    const small = { a: box(80, 80, 200, 200) };
    expect(faults({ staging: BESIDE, states: small })).toContain('covers only 3% of the place the animation has.');
    expect(faults({ staging: BESIDE, states: small })).toContain('the bottom 74% of the place the animation has is empty.');
    expect(faults({ staging: BESIDE, states: { a: box(80, 700, 300, 300) } })).toContain('the top 65% of the place the animation has is empty.');
    expect(faults({ states: small })).toContain('the bottom 74% of the frame is empty.');
  });

  it('reads a text at the scale of the viewport', () => {
    const states = { title: box(80, 80, 900, 80), a: box(191, 230, 770, 770) };
    const seenThrough = (camera?: Camera): string => designFaults(story([text('title'), icon('a')], [{ staging: BESIDE, states, ...(camera ? { camera } : {}) }])).join();
    expect(seenThrough()).not.toContain('too small');
    expect(seenThrough({ x: 0, y: 0, width: 2304, height: 2160 })).toContain('text too small to read: "title" (40)');
  });

  it('compares the shape of a card only between viewports of one size', () => {
    const wide = { c: box(80, 80, 1760, 920) };
    const narrow = { c: box(80, 80, 992, 920) };
    const shapes = (pictures: Picture[]): string[] => designFaults(story([card('c')], pictures)).filter((fault) => fault.includes('changes its shape'));
    expect(shapes([{ staging: BESIDE, states: narrow }, { states: wide }])).toEqual([]);
    expect(shapes([{ staging: BESIDE, states: narrow }, { staging: { ...BESIDE, side: 'right' }, states: { c: box(80, 80, 992, 400) } }])).toHaveLength(1);
    expect(shapes([{ states: narrow }, { states: wide }])).toHaveLength(1);
    // The speaker's picture between two of one size does not hide the change.
    expect(shapes([{ states: narrow }, { staging: SPEAKER, states: narrow }, { states: wide }])).toHaveLength(1);
  });
});

describe('the advice of the design faults in a narrow or tall picture', () => {
  const panel = [card('c'), { ...icon('mark'), parentId: 'c' } as Element, text('name', 'Plan', { parentId: 'c' })];
  /** A panel over most of the picture, with an icon of 80 and a label 50 high on it. */
  const low = (width: number, height: number, scale = 1) => {
    const [w, h] = [width - 160, height - 160];
    return { c: box(80 * scale, 80 * scale, w * scale, h * scale), mark: box(0.1, 0.1, 80 / w, 80 / h), name: box(0.1, 0.5, 600 / w, 50 / h) };
  };
  const LABELS = "Picture \"P1\": labels in panels too small to read: \"name\" (50). A text in a panel must be at least 56 high as seen. A panel's \"width\" and \"height\" are its units, not its size on screen: give it a larger cell (a larger area, fewer panels beside it, a closer camera), or give the text a taller box in the panel's units.";
  const ICONS = "Picture \"P1\": panels or cards too small for their icons: \"c\" (80) (the icon's size as seen). Their icon grows with them: give each a larger cell (a larger area, fewer panels beside it, a closer camera), or the icon a larger box in the panel's units, so it is at least 96 across.";
  const DOWN = ' In a tall picture, stand things one under another and give each a row of its own; a flow or a timeline goes down with "direction": "down".';

  it.each<[string, Staging | undefined, Frame, number, number]>([
    ['beside 60%', BESIDE, DEMO_FRAME, 1152, 1080],
    ['beside 70%', BESIDE_70, DEMO_FRAME, 1344, 1080],
    ['stacked 50%', STACKED, VERTICAL_FRAME, 1080, 960],
    ['stacked 60%', STACKED_60, VERTICAL_FRAME, 1080, 1152],
    ['a whole 9:16 picture', undefined, VERTICAL_FRAME, 1080, 1920],
  ])('says how wide the picture is when a panel is too small in %s', (_name, staging, frame, width, height) => {
    const narrow = ` This picture is only ${width} wide: stand fewer panels side by side, or one under another.`;
    expect(designFaults(story(panel, [{ ...(staging ? { staging } : {}), states: low(width, height) }], frame))).toEqual([LABELS + narrow, ICONS + narrow]);
  });

  it('leaves the words of a picture 1920 wide as they were, also with a closer camera', () => {
    expect(designFaults(story(panel, [{ states: low(1920, 1080) }]))).toEqual([LABELS, ICONS]);
    expect(designFaults(story(panel, [{ staging: OVER, states: low(1920, 1080) }]))).toEqual([LABELS, ICONS]);
    expect(designFaults(story(panel, [{ camera: { x: 0, y: 0, width: 960, height: 540 }, states: low(1920, 1080, 0.5) }]))).toEqual([LABELS, ICONS]);
  });

  it('says how to fill a tall picture whose bottom or top is empty', () => {
    const tall = (y: number): string[] => designFaults(story([icon('a')], [{ states: { a: box(80, y, 920, 920) } }], VERTICAL_FRAME));
    expect(tall(80)).toEqual([`Picture "P1": the bottom 48% of the frame is empty. Move things down or make them larger.${DOWN}`]);
    expect(tall(920)).toEqual([`Picture "P1": the top 48% of the frame is empty.${DOWN}`]);
  });

  it('does not ask a diagram that goes down already to go down', () => {
    const names = ['Order', 'Pack', 'Ship'];
    const flat = {
      content: { kind: 'panel', type: 'card', width: 700, height: 230, children: [{ id: 'icon', content: { kind: 'icon', icon: 'lucide:star', shape: 'rounded' }, box: { x: 40, y: 45, width: 140, height: 140 } }, { id: 'name', content: { kind: 'text', text: '{{name}}', style: 'title', align: 'left' }, box: { x: 212, y: 65, width: 460, height: 100 } }] },
    };
    const faultsOf = (count: number, fields: Record<string, unknown>): string[] => {
      const ids = names.slice(0, count).map((name) => name.toLowerCase());
      const { faults } = assembleFreeScene(
        {
          templates: { flat },
          elements: [{ id: 'title', content: { kind: 'text', text: 'The way', style: 'title', align: 'left' } }, ...ids.map((id, index) => ({ id, use: 'flat', with: { name: names[index] } }))],
          snapshots: [{ id: 'p1', title: 'P1', areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { diagram: 'flow', ids, ...fields } } }],
          beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }],
          transitions: [],
        },
        [{ id: 's1', text: 'Words.' }],
        'tall',
        { frame: VERTICAL_FRAME },
      );
      return faults.filter((fault) => fault.includes('is empty'));
    };
    const ALREADY = ' Its diagram goes down already: write it with "size": "large", and if that is not enough, put a picture above it.';
    for (const count of [2, 3]) {
      const [line, ...more] = faultsOf(count, { direction: 'down' });
      expect(more).toEqual([]);
      expect(line).toMatch(/the bottom \d+% of the frame is empty\. Move things down or make them larger\./);
      expect(line?.endsWith(ALREADY)).toBe(true);
    }
    expect(faultsOf(3, { direction: 'down', size: 'large' })).toEqual([]);
    expect(faultsOf(2, { direction: 'down', size: 'large' }).join()).toContain(ALREADY);
    expect(faultsOf(3, {}).join()).toContain(DOWN);
  });

  it.each<[string, Staging | undefined, Frame, number]>([
    ['beside', BESIDE, DEMO_FRAME, 1080],
    ['stacked 50%', STACKED, VERTICAL_FRAME, 960],
    ['stacked 60%', STACKED_60, VERTICAL_FRAME, 1152],
    ['a whole wide picture', undefined, DEMO_FRAME, 1080],
  ])('does not say it in %s', (_name, staging, frame, height) => {
    const faults = (y: number): string => designFaults(story([icon('a')], [{ ...(staging ? { staging } : {}), states: { a: box(80, y, 600, 600) } }], frame)).join('\n');
    expect(faults(0)).toMatch(/the bottom \d+% of .+ is empty\. Move things down or make them larger\.$/);
    expect(faults(height - 600)).toMatch(/the top \d+% of .+ is empty\.$/);
  });
});

describe('the space of a picture with a speaker over it', () => {
  const faults = (states: Record<string, ElementState>, staging: Staging = OVER, frame: Frame = DEMO_FRAME): string[] =>
    designFaults(story(Object.keys(states).map(icon), [{ staging, states }], frame));

  it('has no empty bottom in 9:16 when everything stands above the speaker', () => {
    const above = { a: box(80, 230, 920, 920) };
    expect(faults(above, OVER, VERTICAL_FRAME)).toEqual([]);
    expect(faults(above, { kind: 'content' }, VERTICAL_FRAME).join()).toContain('the bottom 40% of the frame is empty. Move things down');
  });

  it('has one in 16:9 when nothing stands beside the speaker', () => {
    const above = { a: box(80, 80, 390, 390), b: box(1400, 80, 390, 390) };
    expect(faults(above)).toEqual(['Picture "P1": the bottom 56% of the frame is empty beside the speaker. Move things down or make them larger.']);
    expect(faults(above, { kind: 'content' })).toEqual(['Picture "P1": the bottom 56% of the frame is empty. Move things down or make them larger.']);
    expect(faults({ a: box(640, 600, 390, 390), b: box(1400, 600, 390, 390), c: box(640, 80, 390, 390) })).toEqual([]);
  });

  it.each([[VERTICAL_FRAME, 160, 540, '36% of the frame above the speaker is empty'], [DEMO_FRAME, 300, 520, 'the bottom 52% of the frame is empty beside the speaker']] as const)('has an empty bottom under a title and three icons (%o)', (frame, size, bottom, words) => {
    const step = frame === DEMO_FRAME ? 580 : 300;
    const icons = Object.fromEntries(['a', 'b', 'c'].map((id, index) => [id, box(80 + index * step, bottom - size, size, size)]));
    expect(faults({ title: box(80, 80, 900, 110), ...icons }, OVER, frame).join()).toContain(words);
  });

  it('has no empty top because of the place under the speaker', () => {
    expect(faults({ a: box(660, 300, 600, 480) })).toEqual([]);
  });

  it('counts the place on neither side of what is covered', () => {
    // A picture of 1920 × 1080 less a place of 538 × 538: 200 × 200 are 2.2% of it.
    expect(faults({ a: box(1640, 100, 200, 200) })).toContainEqual(expect.stringContaining('what is seen covers only 2% of the frame.'));
    // 9:16 less a place of 486 × 648: 500 × 450 are 12.8% of it, and 10.9% of the whole picture.
    const small = { a: box(290, 700, 500, 450) };
    expect(faults(small, OVER, VERTICAL_FRAME).join()).not.toContain('covers only');
    expect(faults(small, { kind: 'content' }, VERTICAL_FRAME).join()).toContain('covers only 11%');
    // Two things at two corners of the place: their bounds are 560 × 600, nearly all of it under the speaker.
    const around = { a: box(60, 440, 100, 100), b: box(520, 940, 100, 100) };
    expect(faults(around).join()).toContain('covers only 3%');
  });
});

describe('cameraShapeFaults', () => {
  it.each<[string, Staging | undefined, Frame, string]>([
    ['content', undefined, DEMO_FRAME, "a camera keeps the frame's shape (height = width × 9/16)"],
    ['over', OVER, DEMO_FRAME, "a camera keeps the frame's shape (height = width × 9/16)"],
    ['content in 9:16', undefined, VERTICAL_FRAME, "a camera keeps the frame's shape (height = width × 16/9)"],
    ['beside 60', BESIDE, DEMO_FRAME, 'a camera keeps the shape of the place the animation has (1152 × 1080 here: height = width × 15/16)'],
    ['beside 70', BESIDE_70, DEMO_FRAME, 'a camera keeps the shape of the place the animation has (1344 × 1080 here: height = width × 45/56)'],
    ['stacked 50', STACKED, VERTICAL_FRAME, 'a camera keeps the shape of the place the animation has (1080 × 960 here: height = width × 8/9)'],
    ['stacked 60', STACKED_60, VERTICAL_FRAME, 'a camera keeps the shape of the place the animation has (1080 × 1152 here: height = width × 16/15)'],
  ])('names the shape in %s', (_name, staging, frame, words) => {
    const picture = { ...(staging ? { staging } : {}), camera: { x: 0, y: 0, width: 960, height: 700 } };
    expect(cameraShapeFaults(story([], [picture], frame))).toEqual([`Picture "P1": ${words}; this one is 960 × 700.`]);
  });

  it('accepts a camera in the shape of its viewport', () => {
    expect(cameraShapeFaults(story([], [{ staging: BESIDE, camera: { x: 0, y: 0, width: 576, height: 540 } }, { staging: BESIDE_70, camera: { x: 0, y: 0, width: 672, height: 540 } }]))).toEqual([]);
  });
});

describe('the picture checks see what the viewport shows', () => {
  it('leaves out what lies outside the viewport', () => {
    const states = { a: box(1300, 300, 300, 300), b: box(1350, 300, 300, 300) };
    expect(keySnapshotIssues(story([icon('a'), icon('b')], [{ staging: BESIDE, states }]))).toEqual([]);
    expect(keySnapshotIssues(story([icon('a'), icon('b')], [{ states }])).map(({ issue }) => issue.kind)).toEqual(['overlap']);
  });

  it('names what the edge of the viewport cuts', () => {
    const cut = story([icon('a')], [{ staging: BESIDE, states: { a: box(952, 300, 300, 300) } }]);
    expect(keySnapshotIssues(cut).map(({ issue }) => issue.kind)).toEqual(['cut-off']);
    expect(allFreeFaults(cut, [{ id: 's', text: 'Words.' }]).join()).toContain('"a" is 33% outside the view');
  });

  it('names a line that leads out of the viewport', () => {
    const line: Element = { id: 'line', content: { kind: 'connector', fromId: 'a', toId: 'b' } };
    const states = { a: box(100, 300, 200, 200), b: box(1400, 300, 200, 200), line: box(0, 0, 0, 0, { draw: 1 }) };
    expect(offFrameConnectors(story([icon('a'), icon('b'), line], [{ states }]))).toEqual([]);
    expect(offFrameConnectors(story([icon('a'), icon('b'), line], [{ staging: BESIDE, states }]))).toHaveLength(1);
  });

  it('judges a drawing on the bare stage as far as the viewport reaches', () => {
    const drawing: Element = { id: 'd', content: { kind: 'drawing', width: 400, height: 200, parts: [{ tag: 'text', attrs: { x: 40, y: 120, fontSize: 40, fill: '#111827' }, text: 'Hello' }] } };
    const at = (x: number, staging?: Staging): number => drawingContrast(story([drawing], [{ states: { d: box(x, 300, 400, 200) }, ...(staging ? { staging } : {}) }])).faults.length;
    expect(at(1000)).toBe(1);
    expect(at(1100, BESIDE)).toBe(0);
    expect(at(700, BESIDE)).toBe(1);
  });
});

describe('a picture that the speaker fills', () => {
  const words = 'A body of many words that takes far more lines than the small box it was given has room for, again and again';
  const elements = [text('title'), icon('a'), { ...text('two', words), content: { kind: 'text', text: words, style: 'title', lines: 2 } } as Element, { ...text('body', words), content: { kind: 'text', text: words, style: 'body' } } as Element];
  const leftovers = { title: box(80, 80, 40, 20), a: box(80, 80, 40, 40), two: box(80, 300, 200, 60), body: box(80, 600, 200, 40) };
  const areas: SnapshotArea[] = [{ name: 'main', role: 'main', level: 1, box: { x: 0, y: 0, width: 10, height: 10 }, ids: [] }];
  const checks = [designFaults, textOverlapFaults, twoLineFaults, bodyCutFaults, areaFaults, (project: Project) => keySnapshotIssues(project)];

  it('has no fault, whatever is left under the speaker', () => {
    const covered = story(elements, [{ staging: SPEAKER, states: leftovers, areas }]);
    for (const check of checks) expect(check(covered)).toEqual([]);
    const seen = story(elements, [{ states: leftovers, areas }]);
    for (const check of checks) expect(check(seen).length).toBeGreaterThan(0);
  });

  it('still rests a body that a later picture shows', () => {
    const { body } = leftovers;
    const project = story([elements[3]!], [{ staging: SPEAKER, states: { body } }, { states: { body: box(80, 600, 400, 80) } }]);
    expect(bodyCutFaults(project)).toEqual([expect.stringContaining('Picture "P1": body text longer than its box')]);
  });
});

describe('motionIssues in a change of layout', () => {
  it('may be empty under a speaker who grows over the picture', () => {
    const a = { a: box(400, 300, 300, 300) };
    const gone = { a: box(400, 300, 300, 300, { opacity: 0 }) };
    const timed = (second: Picture): Project => {
      const project = story([icon('a')], [{ states: a }, { states: gone, ...second }]);
      return { ...project, story: { ...project.story, transitions: project.story.transitions.map((move) => ({ ...move, timing: { a: { start: 0, end: 0.3 } } })) } };
    };
    expect(motionIssues(timed({})).map(({ kind }) => kind)).toEqual(['empty']);
    expect(motionIssues(timed({ staging: SPEAKER }))).toEqual([]);
  });

  it('keeps two columns apart from beside to content and back', () => {
    const elements = [{ id: 'title', content: { kind: 'text', text: 'The plan', style: 'title' } }, ...['a', 'b'].map((id) => ({ id, content: { kind: 'icon', icon: 'lucide:star', shape: 'circle' } }))];
    const areas = { template: ['header header', 'left right'], columns: ['1fr', '1fr'] };
    const contents = { header: { ids: ['title'] }, left: { ids: ['a'] }, right: { ids: ['b'] } };
    const picture = (id: string, staging: Staging) => ({ id, title: id, areas, contents, staging });
    const { project, faults } = assembleFreeScene(
      {
        elements,
        snapshots: [picture('p1', BESIDE), picture('p2', { kind: 'content' }), picture('p3', BESIDE)],
        beats: ['p1', 'p2', 'p3'].map((snapshotId, index) => ({ id: `b${index}`, snapshotId, speechSegmentId: `s${index + 1}` })),
        transitions: [['p1', 'p2'], ['p2', 'p3']].map(([fromSnapshotId, toSnapshotId]) => ({ id: `to-${toSnapshotId}`, fromSnapshotId, toSnapshotId, durationSeconds: 1, ease: 'settle' })),
      },
      ['One.', 'Two.', 'Three.'].map((words, index) => ({ id: `s${index + 1}`, text: words })),
      'columns',
    );
    expect(faults).toEqual([]);
    expect(motionIssues(project!)).toEqual([]);
  });

  it('lets content scroll under an anchored header while the layout changes', () => {
    const elements = [icon('a'), text('head', 'Plan', { anchor: 'view' })];
    const a = box(300, 400, 200, 200);
    // The camera travels down over the content; the header is at the same pixels of both viewports.
    const pictures: Picture[] = [
      { staging: STACKED, states: { a, head: box(80, 80, 600, 110) } },
      { camera: { x: 0, y: 600, width: 1080, height: 1920 }, states: { a, head: box(80, 680, 600, 110) } },
    ];
    expect(motionIssues(story(elements, pictures, VERTICAL_FRAME))).toEqual([]);
    const moved = pictures.map((picture, index) => (index === 0 ? picture : { ...picture, states: { a, head: box(80, 720, 600, 110) } }));
    expect(motionIssues(story(elements, moved, VERTICAL_FRAME)).map(({ kind }) => kind)).toEqual(['crossing']);
  });
});
