import { describe, expect, it } from 'vitest';
import type { FreeSegment } from '../free/faults';
import { assembleKeyFrames } from '../key-frames/assemble';
import { keepsHold, keyFrameFaults, moveHolds } from '../key-frames/checks';
import { compareKeyFrames, fixedFrameFaults, frameDifferences, type KeyFramesSide } from '../key-frames/compare';
import { partIsSame } from '../key-frames/part-change';
import { frameParts } from '../key-frames/parts';
import { readKeyFramesAnswer } from '../key-frames/read';
import type { HintMove } from '../key-frames/types';
import { VERTICAL_FRAME, type Camera, type Frame, type Snapshot } from '../types';

type Json = Record<string, unknown>;

const BESIDE = { kind: 'beside', side: 'left' };
const SPEAKER = { kind: 'speaker' };
const WIDE = 1920;

/** A camera in the shape of a viewport. */
const camera = (width: number, shape: number, x = 0, y = 0): Camera => ({ x, y, width, height: width * shape });
const IN_BESIDE = 1080 / 1152;
const IN_OUTPUT = 1080 / WIDE;

const icon = (id: string): Json => ({ id, content: { kind: 'icon', icon: 'lucide:store', shape: 'circle' } });
const SHOP = { shop: { x: 200, y: 300, width: 400, height: 400, opacity: 1 } };

interface Picture {
  staging?: Json;
  camera?: Camera;
  states?: Json;
  title?: string;
}

/** Frames p1, p2, …: each shows the shop; the hint into each after the first has the given words. */
function storyboard(pictures: Picture[], moves: HintMove[] = ['move'], keeps: string[] = []): Json {
  return {
    keyVisuals: [{ id: 'shop', name: 'Shop', role: 'The shop.', elementId: 'shop' }],
    elements: [icon('shop')],
    snapshots: pictures.map((picture, index) => ({ id: `p${index + 1}`, title: `P${index + 1}`, states: SHOP, ...picture, ...(index > 0 ? { hint: { moves, text: 'The move.', keeps } } : {}) })),
    scenes: [{ id: 'main', title: 'Main', beats: pictures.map((_, index) => ({ id: `b${index + 1}`, snapshotId: `p${index + 1}`, speechSegmentId: `s${index + 1}` })) }],
  };
}

function sideOf(answer: Json, frame?: Frame): KeyFramesSide {
  const count = (answer.snapshots as Json[]).length;
  const segments: FreeSegment[] = Array.from({ length: count }, (_, index) => ({ id: `s${index + 1}`, text: 'Words.' }));
  const { project, sheet, faults } = assembleKeyFrames(answer, segments, 'staged', frame ? { frame } : {});
  if (project === null || sheet === null) throw new Error(faults.join('\n'));
  return { project, sheet };
}

const faultsOf = (answer: Json, frame?: Frame): string[] => keyFrameFaults(sideOf(answer, frame).project, readKeyFramesAnswer(answer));
const stillOf = ({ project }: KeyFramesSide, id: string): Snapshot => project.story.snapshots.find((snapshot) => snapshot.id === id)!;

describe('camera words across a change of layout', () => {
  const holds = (pictures: [Picture, Picture]): HintMove[] => {
    const side = sideOf(storyboard(pictures));
    return (['zoom-in', 'zoom-out', 'pan'] as const).filter((move) => moveHolds(side.project, move, stillOf(side, 'p1'), stillOf(side, 'p2')));
  };

  it('hold none of the three without cameras', () => {
    expect(holds([{ staging: BESIDE }, {}])).toEqual([]);
    expect(holds([{}, { staging: BESIDE }])).toEqual([]);
  });

  it('hold for a real zoom and a real pan', () => {
    expect(holds([{ staging: BESIDE }, { camera: camera(960, IN_OUTPUT) }])).toEqual(['zoom-in']);
    expect(holds([{ camera: camera(960, IN_OUTPUT) }, { staging: BESIDE }])).toEqual(['zoom-out']);
    // Both at scale 2, the second further to the right than the first window reaches.
    expect(holds([{ camera: camera(960, IN_OUTPUT) }, { staging: BESIDE, camera: camera(576, IN_BESIDE, 700) }])).toEqual(['pan']);
  });

  it('name the width to stay below or above, which is exact to one unit', () => {
    const into = (move: HintMove, width: number): string[] => faultsOf(storyboard([{}, { staging: BESIDE, camera: camera(width, IN_BESIDE) }], [move]));
    expect(into('zoom-in', 1152)).toEqual(['Key frame "p2": "zoom-in" needs a closer camera than "p1": its animation is 1152 wide here, so a "camera" width below 1094.']);
    expect(into('zoom-in', 1093)).toEqual([]);
    expect(into('zoom-out', 1152)).toEqual(['Key frame "p2": "zoom-out" needs a wider camera than "p1": its animation is 1152 wide here, so a "camera" width above 1210.']);
    expect(into('zoom-out', 1211)).toEqual([]);
    expect(into('pan', 576)).toEqual(['Key frame "p2": "pan" moves the camera sideways at the same size: its animation is 1152 wide here, so give "p2" a "camera" width of about 1152, reaching at least 192 beyond what "p1" shows on the left or the right.']);
  });

  it('name a place for a pan that passes once it is taken, to a smaller and to a larger viewport', () => {
    const pan = (from: Picture, to: Picture, frame?: Frame): string[] => faultsOf(storyboard([from, to], ['pan']), frame);
    expect(pan({}, { staging: BESIDE, camera: camera(1152, IN_BESIDE, 1920 + 192 - 1152) })).toEqual([]);
    expect(pan({}, { staging: BESIDE, camera: camera(1152, IN_BESIDE, -192) })).toEqual([]);
    expect(pan({}, { staging: BESIDE, camera: camera(1152, IN_BESIDE, -190) })).toHaveLength(1);
    // A larger window that reaches beyond a smaller one still shows all of it: it has to leave a part out.
    expect(pan({ staging: BESIDE }, {})).toEqual(['Key frame "p2": "pan" moves the camera sideways at the same size: its animation is 1920 wide here, so give "p2" a "camera" width of about 1920, leaving out at least 116 of what "p1" shows on the left or the right.']);
    expect(pan({ staging: BESIDE }, { camera: camera(1920, IN_OUTPUT, 116) })).toEqual([]);
    expect(pan({ staging: BESIDE }, { camera: camera(1920, IN_OUTPUT, 1152 - 116 - 1920) })).toEqual([]);
    // Viewports of one width, one above the other.
    const stacked = { staging: { kind: 'stacked', speaker: 'top' } };
    expect(pan(stacked, {}, VERTICAL_FRAME)).toEqual([expect.stringContaining('width of about 1080, reaching at least 108 beyond what "p1" shows on the left or the right.')]);
    expect(pan(stacked, { camera: camera(1080, 1920 / 1080, 108) }, VERTICAL_FRAME)).toEqual([]);
    expect(pan({}, { ...stacked, camera: camera(1080, 960 / 1080, -108) }, VERTICAL_FRAME)).toEqual([]);
  });

  it('keep their words between viewports of one size', () => {
    const across = (move: HintMove): string[] => faultsOf(storyboard([{ staging: BESIDE }, { staging: { ...BESIDE, side: 'right' } }], [move]));
    expect(across('zoom-in')).toEqual(['Key frame "p2": "zoom-in" needs a closer camera than "p1" (a smaller "camera" width).']);
    expect(across('zoom-out')).toEqual(['Key frame "p2": "zoom-out" needs a wider camera than "p1" (a larger "camera" width).']);
    expect(across('pan')).toEqual(['Key frame "p2": "pan" moves the camera sideways at the same size; give "p2" a camera of the same width as "p1", in another place.']);
  });

  it('have no camera to move on either side of the speaker', () => {
    const answer = storyboard([{}, { staging: SPEAKER }, { camera: camera(960, IN_OUTPUT) }], ['zoom-in']);
    const fault = (id: string): string => `Key frame "${id}": "zoom-in" has no camera to move: the speaker fills "p2". Use another word, such as "fade" or "move".`;
    expect(faultsOf(answer).filter((each) => each.includes('zoom-in'))).toEqual([fault('p2'), fault('p3')]);
  });
});

describe('a key frame that the speaker fills shows nothing', () => {
  it('does not count towards the two frames of a key visual', () => {
    expect(faultsOf(storyboard([{}, { staging: SPEAKER }]))).toEqual([expect.stringContaining('is seen in 1 key frame(s)')]);
    expect(faultsOf(storyboard([{}, { staging: SPEAKER }, {}]))).toEqual([]);
  });

  it('is no frame of a key visual or a building block in the sheet', () => {
    const { sheet } = sideOf(storyboard([{}, { staging: SPEAKER }, {}]));
    expect(sheet.keyVisuals[0]?.frames).toEqual(['p1', 'p3']);
    expect(sheet.blocks.map(({ frames }) => frames)).toEqual([['p1', 'p3']]);
  });

  it('keeps nothing', () => {
    const answer = storyboard([{}, { staging: SPEAKER }, {}], ['move'], ['shop']);
    expect(faultsOf(answer)).toEqual([]);
    const side = sideOf(answer);
    expect(side.sheet.rows.map(({ hint }) => hint?.keeps)).toEqual([undefined, [], []]);
    expect(keepsHold(stillOf(side, 'p1'), stillOf(side, 'p2'), 'shop')).toBe(false);
    expect(keepsHold(stillOf(side, 'p1'), stillOf(side, 'p3'), 'shop')).toBe(true);
  });
});

describe('what a hint keeps', () => {
  it('is a title only where the same words are on both sides', () => {
    const areas: Json = { areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: ['shop'] } }, states: undefined };
    const title: Json = { id: 'title', content: { kind: 'text', text: 'One', style: 'title', align: 'left' } };
    const pictures = [areas, { ...areas, texts: { title: 'Two' } }, { ...areas, texts: { title: 'Two' } }] as Picture[];
    const answer = JSON.parse(JSON.stringify({ ...storyboard(pictures, ['move'], ['title', 'shop']), elements: [title, icon('shop')] })) as Json;
    expect(sideOf(answer).sheet.rows.map(({ hint }) => hint?.keeps)).toEqual([undefined, ['shop'], ['title', 'shop']]);
  });
});

describe('what a hint keeps, by a name that is no element', () => {
  it('is a fault, and is not on the sheet', () => {
    const answer = storyboard([{}, {}], ['move'], ['shop', 'ghost']);
    expect(faultsOf(answer)).toContain('Key frame "p2": its hint keeps "ghost", which is no element.');
    expect(sideOf(answer).sheet.rows.map(({ hint }) => hint?.keeps)).toEqual([undefined, ['shop']]);
  });
});

describe('a fixed frame that the speaker fills, when its neighbour changes', () => {
  const AREAS: Json = { areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: ['shop'] } } };
  const beside: Json = { id: 'p1', staging: BESIDE, ...AREAS };
  const covered: Json = { id: 'p2', staging: SPEAKER, ...AREAS };
  const content: Json = { id: 'p3', ...AREAS };

  /** A story of the pictures; each says the segment of its own number. */
  function story(pictures: Json[]): KeyFramesSide {
    const answer = {
      keyVisuals: [{ id: 'shop', name: 'Shop', role: 'The shop.', elementId: 'shop' }],
      elements: [{ id: 'title', content: { kind: 'text', text: 'The plan', style: 'title', align: 'left' } }, icon('shop')],
      snapshots: pictures.map((picture, index) => ({ title: String(picture.id), ...picture, ...(index > 0 ? { hint: { moves: ['fade'], text: 'The move.', keeps: [] } } : {}) })),
      scenes: [{ id: 'main', title: 'Main', beats: pictures.map(({ id }) => ({ id: `b-${String(id)}`, snapshotId: id, speechSegmentId: String(id).replace('p', 's') })) }],
    };
    const { project, sheet, faults } = assembleKeyFrames(answer, ['s1', 's2', 's3'].map((id) => ({ id, text: 'Words.' })), 'staged');
    if (project === null || sheet === null) throw new Error(faults.join('\n'));
    return { project, sheet };
  }

  it.each<[string, Json[]]>([
    ['gets the whole picture', [{ ...beside, staging: { kind: 'content' } }, covered, content]],
    ['gets a camera', [{ ...beside, camera: camera(576, IN_BESIDE, 100) }, covered, content]],
    ['is left out', [covered, content]],
  ])('is the same when the frame before it %s', (_name, pictures) => {
    const [before, after] = [story([beside, covered, content]), story(pictures)];
    // Its boxes did follow the neighbour.
    expect(stillOf(after, 'p2').states).not.toEqual(stillOf(before, 'p2').states);
    expect(fixedFrameFaults(before, after, { frames: ['p2'], approved: ['p2'], keyVisuals: ['shop'] })).toEqual([]);
  });
});

describe('frameDifferences: the layout', () => {
  const differences = (was: Picture, is: Picture): unknown[] => frameDifferences(sideOf(storyboard([{}, was])), sideOf(storyboard([{}, is])), 'p2');

  it('names a new layout, and no camera with it', () => {
    expect(differences({}, { staging: BESIDE })).toEqual([{ kind: 'staging' }]);
    expect(differences({ camera: camera(960, IN_OUTPUT) }, { staging: BESIDE, camera: camera(700, IN_BESIDE) })).toEqual([{ kind: 'staging' }]);
    expect(differences({ title: 'One' }, { title: 'Two', staging: BESIDE })).toEqual([{ kind: 'title' }, { kind: 'staging' }]);
  });

  describe('and the content in it', () => {
    /** The shop, a number, some words and a drawing with a word, beside each other. */
    interface Content {
      sales?: number;
      words?: string;
      drawn?: string;
      width?: number;
      tone?: string;
      icon?: string;
    }
    const PLACE = { x: 100, y: 100, width: 200, height: 200, opacity: 1 };
    const side = (staging: Json, { sales = 5, words = 'Open', drawn = 'North', width = 400, tone = 'primary', icon: name = 'store' }: Content, unseen: string[] = [], x = 0): KeyFramesSide => {
      const base = storyboard([{}, { staging }]);
      const elements = [
        { id: 'shop', tone, content: { kind: 'icon', icon: `lucide:${name}`, shape: 'circle' } },
        { id: 'sales', content: { kind: 'figure', value: sales, label: 'sales' } },
        { id: 'words', content: { kind: 'text', text: words, style: 'title' } },
        { id: 'map', content: { kind: 'drawing', width, height: 300, parts: [{ tag: 'text', attrs: { x: width / 2, y: 100, fontSize: 40, fill: 'tone:light' }, text: drawn }] } },
      ];
      const states = Object.fromEntries(elements.map(({ id }, index) => [id, { ...PLACE, x: x + 220 * index, opacity: unseen.includes(id) ? 0 : 1 }]));
      return sideOf({ ...base, elements, snapshots: (base.snapshots as Json[]).map((snapshot) => ({ ...snapshot, states })) });
    };
    const inNewLayout = (now: Content, unseen: string[] = []): unknown[] => frameDifferences(side({ kind: 'content' }, {}), side(BESIDE, now, unseen, 30), 'p2');
    const LAYOUT = { kind: 'staging' };

    it('is no change when it only has other places, sizes and looks', () => {
      expect(inNewLayout({ width: 700, tone: 'accent' })).toEqual([LAYOUT]);
    });

    it.each<[string, Content, string]>([
      ['a number', { sales: 6 }, 'sales'],
      ['the words', { words: 'Closed' }, 'words'],
      ['a word in a drawing', { drawn: 'South' }, 'map'],
      ['the icon', { icon: 'house' }, 'shop'],
    ])('names %s that changed', (_, now, elementId) => {
      expect(inNewLayout(now)).toEqual([LAYOUT, { kind: 'element', elementId }]);
    });

    it('names what is gone and what is new', () => {
      expect(inNewLayout({}, ['sales'])).toEqual([LAYOUT, { kind: 'hidden', elementId: 'sales' }]);
      expect(frameDifferences(side(BESIDE, {}, ['words']), side({ kind: 'content' }, {}), 'p2')).toEqual([LAYOUT, { kind: 'shown', elementId: 'words' }]);
    });

    it('is not listed when the speaker fills the picture before or after', () => {
      expect(differences({}, { staging: SPEAKER, states: undefined })).toEqual([LAYOUT]);
      expect(differences({ staging: SPEAKER, states: undefined }, {})).toEqual([LAYOUT]);
    });

    it('has every change of place and look within one layout, as before', () => {
      const kinds = frameDifferences(side(BESIDE, {}), side(BESIDE, { tone: 'accent' }, [], 30), 'p2');
      expect(kinds).toContainEqual({ kind: 'state', elementId: 'shop' });
      expect(kinds).toContainEqual({ kind: 'element', elementId: 'shop' });
    });
  });

  it('is the same when only a default is written out', () => {
    expect(differences({}, { staging: { kind: 'content' } })).toEqual([]);
    expect(differences({ staging: BESIDE }, { staging: { ...BESIDE, share: 60 } })).toEqual([]);
  });

  it('names a camera that moved in the same layout', () => {
    expect(differences({ staging: BESIDE }, { staging: BESIDE, camera: camera(576, IN_BESIDE) })).toEqual([{ kind: 'camera' }]);
    expect(differences({ staging: BESIDE }, { staging: BESIDE, camera: camera(1152, IN_BESIDE) })).toEqual([]);
  });

  it('does not compare the cameras of a frame that the speaker fills', () => {
    const before = sideOf(storyboard([{}, { staging: SPEAKER }]));
    const after = sideOf(storyboard([{ camera: camera(960, IN_OUTPUT) }, { staging: SPEAKER }]));
    expect(compareKeyFrames(before, after).frames.map(({ change }) => change)).toEqual(['changed', 'same']);
  });

  it('faults a fixed frame whose layout changed, in words for the model', () => {
    const fixed = { frames: ['p2'], approved: ['p2'], keyVisuals: [] };
    expect(fixedFrameFaults(sideOf(storyboard([{}, {}])), sideOf(storyboard([{}, { staging: BESIDE }])), fixed)).toEqual([
      'Key frame "p2" (1.2) is fixed (approved) but changed: its layout changed. It must look exactly as it was.',
    ]);
  });
});

describe('the parts of a key frame in a viewport', () => {
  const shop = { kind: 'element', id: 'shop' } as const;

  it('have boxes in shares of the viewport', () => {
    const [part] = frameParts(sideOf(storyboard([{ staging: BESIDE }, {}])), 'p1');
    expect(part?.box.x).toBeCloseTo(200 / 1152, 9);
    expect(part?.box.width).toBeCloseTo(400 / 1152, 9);
    expect(part?.box.height).toBeCloseTo(400 / 1080, 9);
    const [tall] = frameParts(sideOf(storyboard([{ staging: { kind: 'stacked', speaker: 'top' } }, {}]), VERTICAL_FRAME), 'p1');
    expect(tall?.box.height).toBeCloseTo(400 / 960, 9);
  });

  it('are none under a speaker', () => {
    expect(frameParts(sideOf(storyboard([{}, { staging: SPEAKER }])), 'p2')).toEqual([]);
  });

  it('are the same only in a viewport of one size', () => {
    const isSame = (was: Picture, is: Picture): boolean => partIsSame(sideOf(storyboard([was, {}])), sideOf(storyboard([is, {}])), 'p1', shop);
    expect(isSame({ staging: BESIDE }, { staging: BESIDE })).toBe(true);
    expect(isSame({ staging: BESIDE }, { staging: { ...BESIDE, side: 'right' } })).toBe(true);
    expect(isSame({}, { staging: BESIDE })).toBe(false);
    expect(isSame({}, { staging: SPEAKER })).toBe(false);
    // The same share of another viewport is another size on the output.
    const half = { shop: { x: 0, y: 0, width: 576, height: 540, opacity: 1 } };
    const whole = { shop: { x: 0, y: 0, width: 960, height: 540, opacity: 1 } };
    expect(isSame({ staging: BESIDE, states: half }, { states: whole })).toBe(false);
  });
});
