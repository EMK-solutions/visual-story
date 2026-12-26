import type { FramePart } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import type { StoryboardNote } from '@/lib/storyboard-doc';
import { noteGroups, notePins, type NoteGroup } from '../note-list';
import { STEPS_SCENE_ID, STEPS_VIEW } from './note-host';
import { areaRef, elementRef, partOf, stepsParts } from './steps-parts';

const note = (id: string, over: Partial<StoryboardNote>): StoryboardNote => ({ id, scope: 'story', versionId: 'v1', text: id, at: '2026-12-22T10:00:00.000Z', ...over });
const onFrame = (frameId: string) => ({ scope: 'frame', target: frameId }) as const;
const onScene = { scope: 'scene', target: STEPS_SCENE_ID } as const;
const partsOf = (frameId: string) => stepsParts(frameId as 'k1' | 'k2' | 'k3');

function groupsOf(notes: StoryboardNote[], frameId = 'k2'): NoteGroup[] {
  const scene = STEPS_VIEW.scenes[0];
  const frame = scene?.frames.find(({ snapshotId }) => snapshotId === frameId);
  if (!scene || !frame) throw new Error(`No frame ${frameId}`);
  return noteGroups(notes, 'v1', scene, frame, STEPS_VIEW, partsOf);
}
const words = (groups: NoteGroup[]) => groups.map(({ title, notes }) => [title, ...notes.map(({ number, where, note: { id } }) => `${number} ${id}: ${where}`)]);

const SCENE_NOTE = note('scene-part', { ...onScene, on: { frameId: 'k3', part: elementRef('call') } });

describe('noteGroups', () => {
  it('lists the frame, the scene and the story in order, with numbers through them', () => {
    const notes = [
      note('story', {}),
      SCENE_NOTE,
      note('part', { ...onFrame('k2'), on: { frameId: 'k2', part: elementRef('brief') } }),
      note('old-scene', onScene),
      note('old-frame', onFrame('k2')),
      note('lost', { ...onFrame('k2'), on: { frameId: 'k2', part: elementRef('gone') } }),
      note('story-frame', { on: { frameId: 'k2' } }),
      note('nowhere', { on: { frameId: 'k9' } }),
    ];
    const call = partOf(stepsParts('k3'), elementRef('call')).name;
    expect(words(groupsOf(notes))).toEqual([
      ['This frame', '1 part: The brief step', '2 old-frame: Frame 1.2', '3 lost: part not found'],
      ['All of scene 1', `4 scene-part: Frame 1.3 · ${call}`, '5 old-scene: Scene 1'],
      ['Whole story', '6 story: Whole story', '7 story-frame: Frame 1.2', '8 nowhere: frame not found'],
    ]);
  });

  it('marks only a note whose frame is not in the version as lost', () => {
    const notes = [note('nowhere', { on: { frameId: 'k9' } }), note('no-part', { on: { frameId: 'k2', part: elementRef('gone') } }), note('old', {})];
    expect(groupsOf(notes)[0]?.notes.map(({ isLost }) => isLost)).toEqual([true, false, false]);
  });

  it('has a note for a frame that is gone on every frame, last and only to delete', () => {
    const notes = [note('gone', onFrame('k9')), note('gone-part', { ...onFrame('k9'), on: { frameId: 'k9', part: elementRef('brief') } }), note('old-version', { ...onFrame('k9'), versionId: 'v2' }), note('story', {})];
    for (const id of ['k1', 'k2', 'k3']) {
      const groups = groupsOf(notes, id);
      expect(words(groups)).toEqual([
        ['Whole story', '1 story: Whole story'],
        ['Not in this version', '2 gone: frame not found', '3 gone-part: frame not found'],
      ]);
      expect(groups[1]?.notes.every(({ isLost }) => isLost)).toBe(true);
    }
  });

  it('leaves out empty groups, other frames and versions, and notes on blocks and key visuals', () => {
    const notes = [
      note('other-frame', onFrame('k3')),
      note('other-version', { ...onFrame('k2'), versionId: 'v2' }),
      note('block', { scope: 'block', target: 'element:heading' }),
      note('visual', { scope: 'key-visual', target: 'brief-step' }),
    ];
    expect(groupsOf(notes)).toEqual([]);
    expect(groupsOf([...notes, note('story', {})]).map(({ scope }) => scope)).toEqual(['story']);
  });

  it('lists a lost scene, building-block and key-visual note in the last group, also one written on a frame that is there', () => {
    const notes = [
      note('scene', { scope: 'scene', target: 'gone' }),
      note('scene-on', { scope: 'scene', target: 'gone', on: { frameId: 'k2', part: elementRef('brief') } }),
      note('block', { scope: 'block', target: 'template:gone' }),
      note('visual', { scope: 'key-visual', target: 'gone' }),
      note('other-version', { scope: 'block', target: 'template:gone', versionId: 'v2' }),
    ];
    for (const id of ['k1', 'k2', 'k3']) {
      const groups = groupsOf(notes, id);
      expect(words(groups)).toEqual([
        ['Not in this version', '1 scene: scene not found', '2 scene-on: scene not found', '3 block: building block not found', '4 visual: key visual not found'],
      ]);
      expect(groups[0]?.notes.every(({ isLost }) => isLost)).toBe(true);
    }
  });

  it('has a scene note on every frame of the scene, with the frame it was written on', () => {
    const wheres = ['k1', 'k2', 'k3'].map((id) => groupsOf([SCENE_NOTE], id)[0]?.notes[0]?.where);
    const call = partOf(stepsParts('k3'), elementRef('call')).name;
    expect(wheres).toEqual([`Frame 1.3 · ${call}`, `Frame 1.3 · ${call}`, call]);
  });
});

describe('notePins', () => {
  const pinsOf = (notes: StoryboardNote[], frameId: 'k2' | 'k3' = 'k2', parts: readonly FramePart[] = stepsParts(frameId)) => notePins(groupsOf(notes, frameId), frameId, parts);
  const on = (id: string, part = elementRef('brief')) => note(id, { ...onFrame('k2'), on: { frameId: 'k2', part } });

  it('has one pin for all notes on a part, at its top right corner', () => {
    const [pin, ...others] = pinsOf([on('one'), on('two')]);
    const { box } = partOf(stepsParts('k2'), elementRef('brief'));
    expect(others).toEqual([]);
    expect(pin?.notes.map(({ number }) => number)).toEqual([1, 2]);
    expect([pin?.x, pin?.y, pin?.shift]).toEqual([box.x + box.width, box.y, 0]);
  });

  it('has none for a note on the frame, on another frame, or on a part that is not there', () => {
    expect(pinsOf([note('frame', { ...onFrame('k2'), on: { frameId: 'k2' } }), note('old', onFrame('k2')), SCENE_NOTE, on('lost', elementRef('gone'))])).toEqual([]);
    expect(pinsOf([SCENE_NOTE], 'k3').map(({ part }) => part.id)).toEqual(['call']);
  });

  it('moves a pin beside another at the same place, as on a card and its ring', () => {
    expect(pinsOf([on('card'), on('ring', elementRef('brief-ring')), on('rail', areaRef('rail'))]).map(({ part, shift }) => [part.id, shift])).toEqual([
      ['brief', 0],
      ['brief-ring', 1],
      ['rail', 0],
    ]);
  });

  it('stays inside the picture', () => {
    const whole: FramePart = { ...elementRef('brief'), name: 'All', box: { x: 0, y: 0, width: 1, height: 1 }, children: [] };
    expect(pinsOf([on('one')], 'k2', [whole])[0]).toMatchObject({ x: 0.98, y: 0.02 });
  });
});
