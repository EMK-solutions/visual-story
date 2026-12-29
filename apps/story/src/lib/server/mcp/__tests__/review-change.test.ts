import { describe, expect, it } from 'vitest';
import type { StoryboardView } from '@/components/create/storyboard-view';
import { newStoryboard, type StoryboardDoc, type StoryboardNote, type StoryboardVersion } from '@/lib/storyboard-doc';
import { withFrames, withNewNotes, withoutNotes, type WantedNote } from '../review-change';

const NOW = new Date('2026-12-29T10:00:00.000Z');
const AT = NOW.toISOString();

/** A view as far as the changes read it. */
const viewOfIds = (scenes: string[], frames: string[], blocks: string[]): StoryboardView =>
  ({
    scenes: scenes.map((sceneId, index) => ({ sceneId, frames: index === 0 ? frames.map((snapshotId) => ({ snapshotId })) : [] })),
    keyVisuals: [],
    blocks: blocks.map((id) => ({ block: { id } })),
  }) as unknown as StoryboardView;
const VIEW = viewOfIds(['s1', 's2'], ['p1', 'p2', 'p3'], ['element:parcel', 'element:van']);

const docOf = (over: Partial<StoryboardDoc> = {}): StoryboardDoc => ({
  ...newStoryboard('parcel-1a2b3c', 'Parcel', NOW),
  versions: [{ id: 'v1' }, { id: 'v2' }] as StoryboardVersion[],
  currentVersionId: 'v2',
  ...over,
});
const notes = (many: number, versionId: string): StoryboardNote[] =>
  Array.from({ length: many }, (_, index) => ({ id: `n-${versionId}-old-${index}`, scope: 'story', versionId, text: 'Old', at: AT }));

function ids(): () => string {
  let next = 0;
  return () => `n-new-${(next += 1)}`;
}
const add = (wanted: WantedNote[], doc = docOf(), view = VIEW) => withNewNotes(doc, 'v2', view, wanted, NOW, ids());
const note = (scope: WantedNote['scope'], target?: string): WantedNote => ({ scope, ...(target === undefined ? {} : { target }), text: 'Larger' });

describe('withNewNotes', () => {
  it('writes each scope at the end, with the ids in the order wanted, and two notes on one scene', () => {
    const doc = docOf({ notes: notes(1, 'v1') });
    const before = structuredClone(doc);
    const made = add([note('story'), note('scene', 's2'), note('scene', 's2'), note('frame', 'p1'), note('block', 'element:parcel')], doc);
    expect(made.added).toEqual(['n-new-1', 'n-new-2', 'n-new-3', 'n-new-4', expect.stringMatching(/^n-v2-block-/)]);
    expect(made.notes.map(({ id }) => id)).toEqual(['n-v1-old-0', ...made.added]);
    expect(made.notes[1]).toEqual({ id: 'n-new-1', scope: 'story', versionId: 'v2', text: 'Larger', at: AT });
    expect(made.notes[4]).toMatchObject({ scope: 'frame', target: 'p1' });
    expect(doc).toEqual(before);
  });

  it('refuses a second note on a block, in the version and in one call', () => {
    const { notes: held, added } = add([note('block', 'element:parcel')]);
    expect(() => add([note('block', 'element:parcel')], docOf({ notes: held }))).toThrow(
      `Building block element:parcel has a note already (${added[0]}). Delete it first, or write both in one note.`,
    );
    expect(() => add([note('block', 'element:parcel'), note('block', 'element:parcel')])).toThrow('Building block element:parcel is named twice. Write one note.');
  });

  it('refuses a note on an approved frame', () => {
    const doc = docOf({ approvals: [{ versionId: 'v2', frameId: 'p2', at: AT }] });
    expect(() => add([note('frame', 'p2')], doc)).toThrow('Key frame p2 is approved. Take the approval back first, or put the note on its scene.');
  });

  it('asks for a target, or none on the story', () => {
    expect(() => add([note('scene')])).toThrow('A note on a scene needs a target.');
    expect(() => add([note('frame')])).toThrow('A note on a key frame needs a target.');
    expect(() => add([note('block')])).toThrow('A note on a building block needs a target.');
    expect(() => add([note('story', 's1')])).toThrow('A note on the story has no target.');
  });

  it('names the ids of the version for an unknown target, at most 20', () => {
    expect(() => add([note('scene', 'scene-1')])).toThrow('"scene-1" is no scene of version v2. Its scenes: s1, s2. Take the ids from get_version.');
    expect(() => add([note('frame', 'p9')])).toThrow('"p9" is no key frame of version v2. Its key frames: p1, p2, p3. Take the ids from get_version.');
    expect(() => add([note('block', 'x')])).toThrow('"x" is no building block of version v2. Its building blocks: element:parcel, element:van.');
    const many = Array.from({ length: 25 }, (_, index) => `s${index + 1}`);
    expect(() => add([note('scene', 'x')], docOf(), viewOfIds(many, [], []))).toThrow(`Its scenes: ${many.slice(0, 20).join(', ')}, …. Take`);
  });

  it('keeps to the limits of a version and of the storyboard', () => {
    expect(() => add([note('story'), note('story'), note('story')], docOf({ notes: notes(198, 'v2') }))).toThrow(
      'Version v2 has 198 notes and can hold 200. Delete some first, or update the storyboard.',
    );
    expect(add([note('story'), note('story')], docOf({ notes: notes(198, 'v2') })).notes).toHaveLength(200);
    expect(() => add([note('story'), note('story')], docOf({ notes: notes(1999, 'v1') }))).toThrow(
      'The storyboard has 1,999 notes in all versions and can hold 2,000. Delete some first.',
    );
  });

  it('refuses a version that is gone', () => {
    expect(() => add([note('story')], docOf({ versions: [] }))).toThrow('No such version.');
  });
});

describe('withoutNotes', () => {
  const held: StoryboardNote[] = [
    ...notes(2, 'v2'),
    { id: 'n-v2-key-visual-a', scope: 'key-visual', target: 'parcel', versionId: 'v2', text: 'Old', at: AT },
    ...notes(1, 'v1'),
  ];

  it('deletes notes of any scope, without changing the input', () => {
    const doc = docOf({ notes: held });
    expect(withoutNotes(doc, 'v2', ['n-v2-key-visual-a', 'n-v2-old-0']).map(({ id }) => id)).toEqual(['n-v2-old-1', 'n-v1-old-0']);
    expect(doc.notes).toHaveLength(4);
  });

  it('deletes nothing when one id is wrong, also a note of another version', () => {
    expect(() => withoutNotes(docOf({ notes: held }), 'v2', ['n-v2-old-0', 'n-v1-old-0'])).toThrow('Version v2 has no note n-v1-old-0.');
    expect(() => withoutNotes(docOf({ versions: [] }), 'v2', ['n-v2-old-0'])).toThrow('No such version.');
  });
});

describe('withFrames', () => {
  const other = { versionId: 'v1', frameId: 'p1', at: AT };
  const approve = (doc: StoryboardDoc, frames: string[], approved = true) => withFrames(doc, 'v2', VIEW, frames, approved, NOW);

  it('approves and takes back, twice without harm, and leaves other versions', () => {
    const doc = docOf({ approvals: [other] });
    const approved = approve(doc, ['p1', 'p2']);
    expect(approved).toEqual([other, { versionId: 'v2', frameId: 'p1', at: AT }, { versionId: 'v2', frameId: 'p2', at: AT }]);
    expect(approve(docOf({ approvals: approved }), ['p1', 'p2'])).toEqual(approved);
    expect(approve(docOf({ approvals: approved }), ['p1', 'p2', 'p3'], false)).toEqual([other]);
    expect(doc.approvals).toEqual([other]);
  });

  it('refuses a frame with a note of its own, but takes an approval back', () => {
    const doc = docOf({ notes: [{ id: 'n-a', scope: 'frame', target: 'p3', versionId: 'v2', text: 'x', at: AT }] });
    expect(() => approve(doc, ['p1', 'p3'])).toThrow('Key frame p3 has a note of its own. Delete the note first.');
    expect(approve(doc, ['p3'], false)).toEqual([]);
  });

  it('refuses unknown frames and more than 4,000 approvals', () => {
    expect(() => approve(docOf(), ['p9'])).toThrow('"p9" is no key frame of version v2.');
    const full = Array.from({ length: 4000 }, (_, index) => ({ versionId: 'v1', frameId: `f${index}`, at: AT }));
    expect(() => approve(docOf({ approvals: full }), ['p1'])).toThrow('The storyboard can hold 4,000 approvals. Take some back first.');
    expect(() => approve(docOf({ versions: [] }), ['p1'])).toThrow('No such version.');
  });
});
