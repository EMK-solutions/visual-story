import { describe, expect, it } from 'vitest';
import type { StoryboardNote } from '@/lib/storyboard-doc';
import { draftOf, newDraft, notesOn, reachOf, targetOf } from '../note-draft';
import type { Selection, SelectionTarget } from '../selection';
import { areaRef, elementRef } from './steps-parts';

const PLACE = { frameId: 'k2', sceneId: 'steps' };
const selected = (target: SelectionTarget): Selection => ({ ...PLACE, target, isChosen: true });
const partTarget = (ref: ReturnType<typeof elementRef>): SelectionTarget => ({ kind: 'part', part: ref });
const note = (id: string, over: Partial<StoryboardNote>): StoryboardNote => ({ id, scope: 'story', versionId: 'v1', text: id, at: '2026-12-22T10:00:00.000Z', ...over });

const NOTES = [
  note('old-frame', { scope: 'frame', target: 'k2' }),
  note('old-scene', { scope: 'scene', target: 'steps' }),
  note('old-story', {}),
  note('frame', { scope: 'frame', target: 'k2', on: { frameId: 'k2' } }),
  note('part', { scope: 'frame', target: 'k2', on: { frameId: 'k2', part: elementRef('brief') } }),
  note('part-scene', { scope: 'scene', target: 'steps', on: { frameId: 'k2', part: elementRef('brief') } }),
  note('frame-story', { on: { frameId: 'k2' } }),
  note('area', { scope: 'frame', target: 'k2', on: { frameId: 'k2', part: areaRef('brief') } }),
  note('other-part', { scope: 'scene', target: 'steps', on: { frameId: 'k3', part: elementRef('brief') } }),
  note('other-frame', { scope: 'frame', target: 'k3' }),
  note('other-scene', { scope: 'scene', target: 'elsewhere' }),
  note('block', { scope: 'block', target: 'element:brief' }),
];

describe('notesOn', () => {
  it.each([
    ['a part, whatever the reach', partTarget(elementRef('brief')), ['part', 'part-scene']],
    ['an area of the same name', partTarget(areaRef('brief')), ['area']],
    ['the frame, also an old note', { kind: 'frame' }, ['old-frame', 'frame', 'frame-story']],
    ['the scene', { kind: 'scene' }, ['old-scene']],
    ['the story', { kind: 'story' }, ['old-story']],
  ] as const)('gives the notes written on %s', (_, target, ids) => {
    expect(notesOn(NOTES, selected(target)).map(({ id }) => id)).toEqual(ids);
  });
});

describe('drafts', () => {
  it('takes id, origin and reach from a note', () => {
    expect(NOTES.slice(0, 5).map(draftOf)).toEqual([
      { id: 'old-frame', reach: { scope: 'frame', target: 'k2' } },
      { id: 'old-scene', reach: { scope: 'scene', target: 'steps' } },
      { id: 'old-story', reach: { scope: 'story' } },
      { id: 'frame', on: { frameId: 'k2' }, reach: { scope: 'frame', target: 'k2' } },
      { id: 'part', on: { frameId: 'k2', part: elementRef('brief') }, reach: { scope: 'frame', target: 'k2' } },
    ]);
  });

  it('starts on a frame and a part for the frame, on a scene and the story without an origin', () => {
    const reach = { scope: 'frame', target: 'k2' };
    expect(newDraft(selected({ kind: 'frame' }), 'n')).toEqual({ id: 'n', on: { frameId: 'k2' }, reach });
    expect(newDraft(selected(partTarget(elementRef('brief'))), 'n')).toEqual({ id: 'n', on: { frameId: 'k2', part: elementRef('brief') }, reach });
    expect(newDraft(selected({ kind: 'scene' }), 'n')).toEqual({ id: 'n', reach: { scope: 'scene', target: 'steps' } });
    expect(newDraft(selected({ kind: 'story' }), 'n')).toEqual({ id: 'n', reach: { scope: 'story' } });
  });

  it('names what a scope reaches from a place', () => {
    expect((['frame', 'scene', 'story'] as const).map((scope) => reachOf(scope, PLACE))).toEqual([{ scope: 'frame', target: 'k2' }, { scope: 'scene', target: 'steps' }, { scope: 'story' }]);
  });

  it('selects the origin, else the scope', () => {
    expect(targetOf({ frameId: 'k2', part: elementRef('brief') }, 'story')).toEqual(partTarget(elementRef('brief')));
    expect(targetOf({ frameId: 'k2' }, 'scene')).toEqual({ kind: 'frame' });
    expect((['frame', 'scene', 'story'] as const).map((scope) => targetOf(undefined, scope).kind)).toEqual(['frame', 'scene', 'story']);
  });
});
