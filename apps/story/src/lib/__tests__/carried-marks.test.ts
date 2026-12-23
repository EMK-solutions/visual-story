import { describe, expect, it } from 'vitest';
import { assembleKeyFrames, KEY_FRAMES_FIXTURES, KEY_FRAMES_SCENES_FIXTURE, type FreeSegment, type KeyFramesSide } from '@visual-flow/story-core';
import { carriedMarks, noRoomForMarks, type CarryFrom } from '@/lib/carried-marks';
import { MAX_APPROVALS, MAX_NOTES, type StoryboardApproval, type StoryboardNote } from '@/lib/storyboard-doc';
import { withNotesOf } from '@/lib/storyboard-notes';

const AT = '2026-12-22T10:00:00.000Z';
const NOW = new Date('2026-12-22T11:00:00.000Z');
const { parcel } = KEY_FRAMES_FIXTURES;

function sideOf(answer: unknown, segments: readonly FreeSegment[]): KeyFramesSide {
  const { project, sheet } = assembleKeyFrames(answer, segments, 'key-frames');
  if (project === null || sheet === null) throw new Error('The answer did not assemble');
  return { project, sheet };
}
const BEFORE = sideOf(parcel.answer, parcel.segments);
const AFTER = sideOf(KEY_FRAMES_SCENES_FIXTURE.answer, KEY_FRAMES_SCENES_FIXTURE.segments);
/** The road is kept, the warehouse was made again. */
const FROM: CarryFrom = { basedOn: 'v1', kept: { scenes: ['delivery'], frames: ['p3', 'p4'] }, before: BEFORE, after: AFTER };

const note = (scope: StoryboardNote['scope'], target?: string, over: Partial<StoryboardNote> = {}): StoryboardNote => ({ id: `n-${scope}-${target ?? ''}`, scope, ...(target !== undefined ? { target } : {}), versionId: 'v1', text: `On ${target ?? 'the story'}`, at: AT, ...over });
const approval = (frameId: string, versionId = 'v1'): StoryboardApproval => ({ versionId, frameId, at: AT });
const counter = () => {
  let count = 0;
  return () => `n-new-${(count += 1)}`;
};
const carry = (notes: StoryboardNote[], approvals: StoryboardApproval[] = [], from = FROM) => carriedMarks({ notes, approvals }, from, 'v2', NOW, counter());

describe('carriedMarks', () => {
  it.each<[string, StoryboardNote, boolean]>([
    ['a kept key frame', note('frame', 'p3'), true],
    ['a key frame that went', note('frame', 'p1'), false],
    ['a kept scene', note('scene', 'delivery'), true],
    ['a scene that went', note('scene', 'warehouse'), false],
    ['the story', note('story'), true],
    ['a key visual that is there', note('key-visual', 'parcel'), true],
    ['a key visual that is gone', note('key-visual', 'gone'), false],
    ['a block that is there', note('block', BEFORE.sheet.blocks[0]?.id ?? 'none'), true],
    ['a block that is gone', note('block', 'element:gone'), false],
    ['another version', note('story', undefined, { versionId: 'v0' }), false],
  ])('copies a note on %s: %s', (_, one, isCopied) => {
    const { notes } = carry([one]);
    expect(notes).toEqual(isCopied ? [{ ...one, id: 'n-new-1', versionId: 'v2' }] : []);
  });

  it('gives each copy an id of its own and leaves the marks of the base alone', () => {
    const doc = Object.freeze({ notes: Object.freeze([note('story'), note('frame', 'p3')]) as StoryboardNote[], approvals: [] });
    const before = structuredClone(doc);
    expect(carriedMarks(doc, FROM, 'v2', NOW, counter()).notes.map(({ id }) => id)).toEqual(['n-new-1', 'n-new-2']);
    expect(new Set(carriedMarks(doc, FROM, 'v2', NOW).notes.map(({ id }) => id)).size).toBe(2);
    expect(doc).toEqual(before);
  });

  it('copies the approvals of the kept key frames of this version', () => {
    expect(carry([], [approval('p1'), approval('p3'), approval('p4', 'v0')]).approvals).toEqual([{ versionId: 'v2', frameId: 'p3', at: NOW.toISOString() }]);
  });

  it('leaves the approval of a kept key frame that is drawn otherwise now, and copies its notes', () => {
    const { notes, approvals } = carry([note('frame', 'p3')], [approval('p3'), approval('p4')], { ...FROM, redrawn: ['p3'] });
    expect(approvals.map(({ frameId }) => frameId)).toEqual(['p4']);
    expect(notes.map(({ target }) => target)).toEqual(['p3']);
  });

  describe('where a note was written', () => {
    const on = (origin: StoryboardNote['on'], from = FROM) => carry([note('story', undefined, { on: origin })], [], from).notes[0]?.on;

    it('goes with its key frame', () => {
      expect(on({ frameId: 'p1' })).toBeUndefined();
      expect(on({ frameId: 'p3' })).toEqual({ frameId: 'p3' });
    });

    it('keeps an area and a part that is there, and loses a part that is gone, not the note', () => {
      for (const part of [{ kind: 'area', id: 'main' }, { kind: 'element', id: 'house' }] as const) expect(on({ frameId: 'p3', part })).toEqual({ frameId: 'p3', part });
      expect(on({ frameId: 'p3', part: { kind: 'element', id: 'gone' } })).toEqual({ frameId: 'p3' });
    });

    it('follows a text whose wording got another number', () => {
      const text = (id: string, words: string): KeyFramesSide => {
        const rename = (side: KeyFramesSide): KeyFramesSide => {
          const story = side.project.story;
          const elements = [...story.elements, { id, content: { kind: 'text' as const, text: words, style: 'body' as const } }];
          const snapshots = story.snapshots.map((still) => (still.id === 'p3' ? { ...still, states: { ...still.states, [id]: { x: 0, y: 0, width: 100, height: 50, opacity: 1 } } } : still));
          return { ...side, project: { ...side.project, story: { ...story, elements, snapshots } } as KeyFramesSide['project'] };
        };
        return rename(BEFORE);
      };
      const from = { ...FROM, before: text('note--text-3', 'Same words'), after: text('note--text-2', 'Same words') };
      expect(on({ frameId: 'p3', part: { kind: 'element', id: 'note--text-3' } }, from)).toEqual({ frameId: 'p3', part: { kind: 'element', id: 'note--text-2' } });
    });
  });

  it('copies everything for a new look', () => {
    const notes = [note('frame', 'p1'), note('scene', 'warehouse'), note('story', undefined, { on: { frameId: 'p2' } }), note('key-visual', 'parcel')];
    const copied = carry(notes, [approval('p1'), approval('p4')], { ...FROM, kept: null, after: BEFORE });
    expect(copied.notes.map(({ id: _id, versionId: _version, ...rest }) => rest)).toEqual(notes.map(({ id: _id, versionId: _version, ...rest }) => rest));
    expect(copied.approvals.map(({ frameId }) => frameId)).toEqual(['p1', 'p4']);
  });
});

describe('noRoomForMarks', () => {
  const others = (count: number) => Array.from({ length: count }, (_, index) => note('story', undefined, { id: `n-${index}`, versionId: 'v0' }));
  const approved = (count: number) => Array.from({ length: count }, (_, index) => approval(`f${index}`, 'v0'));

  it('is null while the copies fit, counting only what goes along', () => {
    expect(noRoomForMarks({ notes: [...others(MAX_NOTES - 2), note('story')], approvals: [] }, 'v1', FROM.kept)).toBeNull();
    expect(noRoomForMarks({ notes: [...others(MAX_NOTES - 1), note('frame', 'p1')], approvals: [] }, 'v1', FROM.kept)).toBeNull();
  });

  it('counts no approval that stays behind', () => {
    const doc = { notes: [], approvals: [...approved(MAX_APPROVALS), approval('p3')] };
    expect(noRoomForMarks(doc, 'v1', FROM.kept)).toContain('too many approvals');
    expect(noRoomForMarks({ ...doc, approvals: doc.approvals.slice(1) }, 'v1', FROM.kept, ['p3'])).toBeNull();
  });

  it('says what is too many', () => {
    expect(noRoomForMarks({ notes: [...others(MAX_NOTES - 1), note('story')], approvals: [] }, 'v1', FROM.kept)).toBe('This storyboard has too many notes to copy those of the kept scenes. Delete some first.');
    expect(noRoomForMarks({ notes: [], approvals: [...approved(MAX_APPROVALS - 1), approval('p3')] }, 'v1', FROM.kept)).toBe('This storyboard has too many approvals to copy those of the kept scenes. Take some back first.');
    expect(noRoomForMarks({ notes: [...others(MAX_NOTES - 1), note('frame', 'p1')], approvals: [] }, 'v1', null)).toContain('those of version v1.');
  });
});

describe('withNotesOf', () => {
  const local = [note('story'), note('frame', 'p3', { versionId: 'v2', text: 'Changed here' })];

  it('adds the notes of the version that are missing, never one twice', () => {
    const server = [note('frame', 'p3', { versionId: 'v2' }), note('frame', 'p4', { versionId: 'v2' }), note('frame', 'p4', { id: 'n-old', versionId: 'v1' })];
    expect(withNotesOf(local, server, 'v2')).toEqual([...local, server[1]]);
  });

  it('gives the same array when nothing is missing', () => {
    expect(withNotesOf(local, [local[1] as StoryboardNote], 'v2')).toBe(local);
  });
});
