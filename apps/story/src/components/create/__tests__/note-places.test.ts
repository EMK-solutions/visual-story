import { describe, expect, it } from 'vitest';
import type { StoryboardNote } from '@/lib/storyboard-doc';
import { notePlaceWords } from '../note-places';
import { STEPS_SCENE_ID, STEPS_VIEW } from './note-host';
import { elementRef, partOf, stepsParts } from './steps-parts';

const note = (over: Partial<StoryboardNote>): StoryboardNote => ({ id: 'n', scope: 'story', versionId: 'v1', text: 'Text', at: '2026-12-22T10:00:00.000Z', ...over });
const placeOf = (over: Partial<StoryboardNote>) => notePlaceWords(note(over), STEPS_VIEW, (frameId) => stepsParts(frameId as 'k1' | 'k2' | 'k3'));

const BRIEF = { frameId: 'k2', part: elementRef('brief') } as const;
const scene = { scope: 'scene', target: STEPS_SCENE_ID } as const;
const title = STEPS_VIEW.scenes[0]?.title ?? '';
const brief = partOf(stepsParts('k2'), elementRef('brief')).name;
const block = STEPS_VIEW.blocks.find((one) => one.block.id === 'template:step')!.block;
const visual = STEPS_VIEW.keyVisuals[0]!;

describe('notePlaceWords', () => {
  it.each<[string, Partial<StoryboardNote>, string, string | null]>([
    ['a frame note on a part', { scope: 'frame', target: 'k2', on: BRIEF }, `Frame 1.2 · ${brief}`, 'k2'],
    ['a frame note on the frame', { scope: 'frame', target: 'k2', on: { frameId: 'k2' } }, 'Frame 1.2', 'k2'],
    ['a scene note on a part', { ...scene, on: BRIEF }, `Frame 1.2 · ${brief}, for all of scene 1`, 'k2'],
    ['a story note on a frame', { on: { frameId: 'k3' } }, 'Frame 1.3, for the whole story', 'k3'],
    ['a part that is not found', { scope: 'frame', target: 'k2', on: { frameId: 'k2', part: elementRef('gone') } }, 'Frame 1.2 · part not in this version', 'k2'],
    ['a frame that is not found', { scope: 'frame', target: 'k9', on: { frameId: 'k9' } }, 'Frame "k9" (not in this version)', null],
    ['a scene note written on a frame that is not found', { ...scene, on: { frameId: 'k9' } }, 'Frame "k9" (not in this version), for all of scene 1', 'k1'],
    ['a story note written on a frame that is not found', { on: { frameId: 'k9' } }, 'Frame "k9" (not in this version), for the whole story', null],
    ['a scene note of a scene that is not found', { scope: 'scene', target: 'gone', on: BRIEF }, `Frame 1.2 · ${brief}, for a scene that is not in this version`, 'k2'],
    ['a frame note without on', { scope: 'frame', target: 'k2' }, 'Frame 1.2', 'k2'],
    ['a scene note without on', scene, `Scene 1 · ${title}`, 'k1'],
    ['a story note without on', {}, 'Whole story', null],
    ['a building block', { scope: 'block', target: 'template:step' }, `Building block ${block.name}`, block.frames[0]!],
    ['a building block that is gone', { scope: 'block', target: 'template:step-border' }, 'Building block step-border (not in this version)', null],
    ['an element block that is gone', { scope: 'block', target: 'element:ghost' }, 'Building block ghost (not in this version)', null],
    ['a key visual', { scope: 'key-visual', target: visual.id }, `Key visual ${visual.name}`, visual.frames[0]!],
    ['a key visual that is gone', { scope: 'key-visual', target: 'x' }, 'Key visual "x" (not in this version)', null],
    ['a frame that is gone', { scope: 'frame', target: 'k9' }, 'Frame "k9" (not in this version)', null],
    ['a scene that is gone', { scope: 'scene', target: 'x' }, 'Scene "x" (not in this version)', null],
  ])('%s', (_, over, where, frameId) => {
    expect(placeOf(over)).toEqual({ where, frameId });
  });
});
