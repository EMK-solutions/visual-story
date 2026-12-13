import { describe, expect, it } from 'vitest';
import { crowdedSnapshots } from '../lint';
import { fullFrameCamera } from '../camera';
import { DEMO_FRAME } from '../types';
import type { ScriptElement } from '../verbs/cards';
import { boxOf, compile, midX } from './place-helpers';

const EUROPE: ScriptElement = { id: 'europe', content: { kind: 'map', map: 'western-europe', regions: ['FR', 'DE'] } };
const QUIET: ScriptElement = { id: 'quiet', content: { kind: 'map', map: 'western-europe' } };
const TITLE: ScriptElement = { id: 'title', content: { kind: 'text', text: 'Our markets' } };
const FULL = { x: 0, y: 0, width: 1920, height: 1080 };

describe('a map in the opening still', () => {
  it('fills the view, and the camera stays the frame', () => {
    const { snapshots, world, project } = compile([EUROPE], [], { show: ['europe'], line: 'Here is Europe.' });
    expect(boxOf(world(0).europe)).toEqual(FULL);
    expect(snapshots[0]?.camera).toEqual(fullFrameCamera(DEMO_FRAME));
    expect(snapshots[0]?.title).toBe('Western Europe');
    expect(crowdedSnapshots(project)).toEqual([]);
  });

  it('needs no regions', () => {
    const { world, project } = compile([QUIET], [], { show: ['quiet'], line: 'Here is Europe.' });
    expect(boxOf(world(0).quiet)).toEqual(FULL);
    expect(crowdedSnapshots(project)).toEqual([]);
  });

  it('lies behind a title, which is placed as without a map', () => {
    const over = compile([EUROPE, TITLE], [], { show: ['title', 'europe'], area: 'top', line: 'Our markets.' });
    const alone = compile([TITLE], [], { show: ['title'], area: 'top', line: 'Our markets.' });
    expect(boxOf(over.world(0).europe)).toEqual(FULL);
    expect(boxOf(over.world(0).title)).toEqual(boxOf(alone.world(0).title));
    expect(over.snapshots[0]?.camera).toEqual(fullFrameCamera(DEMO_FRAME));
  });

  it('is the only one', () => {
    expect(() => compile([EUROPE, QUIET], [], { show: ['europe', 'quiet'], line: 'Two maps.' })).toThrow('"start" can show one map, not "europe" and "quiet"');
  });
});

describe('a map in other verbs', () => {
  it('is placed in the middle of a picture, in its own shape, with its regions', () => {
    const { world, visible } = compile([EUROPE], [{ verb: 'place', picture: { body: { layout: 'center', items: ['europe'] } }, lines: ['Our markets.'] }]);
    const map = world(-1).europe!;
    expect(map.width / map.height).toBeCloseTo(16 / 9, 6);
    expect(midX(map)).toBeCloseTo(960, 6);
    expect(map.width).toBeLessThan(1920);
    expect(visible(-1)).toEqual(['europe', 'europe-fr', 'europe-de']);
  });

  it('stands under a title in a picture', () => {
    const { visible } = compile([QUIET, TITLE], [{ verb: 'place', picture: { title: { items: ['title'] }, body: { layout: 'center', items: ['quiet'] } }, lines: ['Our markets.'] }]);
    expect(visible(-1).sort()).toEqual(['quiet', 'title']);
  });
});
