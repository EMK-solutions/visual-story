import { describe, expect, it } from 'vitest';
import { assembleKeyFrames, KEY_FRAMES_FIXTURES, type Project, type Staging } from '@visual-flow/story-core';
import type { GuideNote } from '@/lib/generation-input';
import type { StoryboardApproval, StoryboardNote, StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import { DEFAULT_STORY_FORMAT, type StoryFormat, type StoryLayout } from '@/lib/story-format';
import { sceneShows } from '@/lib/storyboard-scenes';
import type { VersionScene } from '@/lib/version-record';
import { matchScenes, sceneStates, scenesOfVersion } from '@/lib/version-scenes';

const AT = '2026-12-22T10:00:00.000Z';
const { parcel } = KEY_FRAMES_FIXTURES;
const TEXTS = parcel.segments.map(({ text }) => text);
const PROJECT = assembleKeyFrames(parcel.answer, parcel.segments, 'parcel').project as Project;

const sceneNote = (text: string, segments: number[], target?: string): GuideNote => ({ scope: 'scene', ...(target !== undefined ? { target } : {}), segments, text });
const versionOf = (over: Partial<StoryboardVersion> = {}, notes: GuideNote[] = []): StoryboardVersion => ({
  id: 'v1',
  createdAt: AT,
  mode: 'storyboard',
  input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: TEXTS }, guide: { core: 'c', version: 'g', params: [], notes } },
  answerFile: 'v1.answer.json',
  projectFile: 'v1.project.json',
  promptFile: null,
  costUsd: null,
  seconds: 1,
  ...over,
});
const doc = (id: string, speech: string, over: Partial<StoryboardScene> = {}): StoryboardScene => ({ id, title: `Title of ${id}`, shows: '', speech, ...over });
const made = (sceneId: string | null, first: number, last = first, title = `Made ${first}`): VersionScene => ({ sceneId, title, shows: '', first, last, answerSceneId: `a-${first}` });

/** The parcel project with these beats per scene (segment numbers per beat). */
function withBeats(...scenes: number[][][]): Project {
  const { story } = PROJECT;
  const ids = scenes.map((_, index) => `s-${index + 1}`);
  const beats = (list: number[][]) => list.map(([first, ...more], index) => ({ id: `b${first}`, snapshotId: `p${index + 1}`, speechSegmentId: `s${first}`, ...(more.length > 0 ? { moreSegmentIds: more.map((n) => `s${n}`) } : {}) }));
  return { ...PROJECT, story: { ...story, sceneIds: ids, scenes: Object.fromEntries(scenes.map((list, index) => [ids[index], { id: ids[index], title: `Model ${index + 1}`, beats: beats(list) }])) } } as Project;
}

describe('sceneShows', () => {
  it('trims the lines and leaves the blank ones out', () => {
    expect(sceneShows('  A board. \r\n\n \u2028 Its tiles.\n')).toBe('A board.\nIts tiles.');
    expect(sceneShows(' \n ')).toBe('');
  });
});

describe('scenesOfVersion', () => {
  it('gives stored scenes as they are, also without a project', () => {
    const scenes = [made('scene-a', 1, 4)];
    expect(scenesOfVersion(versionOf({ scenes }), null)).toBe(scenes);
  });

  it('works out an old version with descriptions, title and text of the notes', () => {
    const version = versionOf({}, [sceneNote('Where an order starts.', [1, 2], 'The  hall'), { scope: 'story', text: 'Calm.' }]);
    expect(scenesOfVersion(version, PROJECT)).toEqual([
      { sceneId: null, title: 'The hall', shows: 'Where an order starts.', first: 1, last: 2, answerSceneId: 'warehouse' },
      { sceneId: null, title: 'On the road', shows: '', first: 3, last: 4, answerSceneId: 'delivery' },
    ]);
  });

  it('reads one segment, and the further segments of a beat', () => {
    const found = scenesOfVersion(versionOf(), withBeats([[1]], [[2, 3], [4]]));
    expect(found?.map(({ title, first, last }) => [title, first, last])).toEqual([
      ['Model 1', 1, 1],
      ['Model 2', 2, 4],
    ]);
  });

  it('is null without a project, and when the beats do not fit the script', () => {
    expect(scenesOfVersion(versionOf(), null)).toBeNull();
    expect(scenesOfVersion(versionOf(), withBeats([[1]], [[3], [4]]))).toBeNull();
    expect(scenesOfVersion(versionOf(), withBeats([[1, 2, 3, 4]], []))).toBeNull();
  });
});

describe('matchScenes', () => {
  const WORDS = ['One.', 'Two.', 'Three.'];
  const pairs = (scenes: StoryboardScene[], from: VersionScene[], segments = WORDS) => {
    const { bySceneId, removed } = matchScenes(scenes, from, segments);
    return { matched: Object.fromEntries([...bySceneId].map(([id, one]) => [id, one.first])), removed: removed.map(({ first }) => first) };
  };
  const A = doc('scene-a', 'One.');
  const B = doc('scene-b', 'Two.');
  const C = doc('scene-c', 'Three.');
  const MADE = [made('scene-a', 1), made('scene-b', 2), made('scene-c', 3)];

  it('tells two scenes with the same words apart by id, and by order without ids', () => {
    const twice = [doc('scene-b', 'Same.'), doc('scene-a', 'Same.')];
    expect(pairs(twice, [made('scene-a', 1), made('scene-b', 2)], ['Same.', 'Same.']).matched).toEqual({ 'scene-a': 1, 'scene-b': 2 });
    expect(pairs(twice, [made(null, 1), made(null, 2)], ['Same.', 'Same.']).matched).toEqual({ 'scene-b': 1, 'scene-a': 2 });
  });

  it('does not give a copy above its original the scene of the original, in a version without ids', () => {
    const original = doc('scene-a', 'One.', { title: 'Made 1' });
    const copy = doc('scene-copy', 'One.', { title: 'Made 1 (copy)' });
    expect(pairs([copy, original], [made(null, 1)])).toEqual({ matched: { 'scene-a': 1 }, removed: [] });
    expect(pairs([copy, { ...original, title: 'Renamed' }], [made(null, 1)]).matched).toEqual({ 'scene-copy': 1 });
  });

  it('follows scenes in another order, a deleted one and one added between', () => {
    expect(pairs([C, A, B], MADE)).toEqual({ matched: { 'scene-a': 1, 'scene-b': 2, 'scene-c': 3 }, removed: [] });
    expect(pairs([A, C], MADE)).toEqual({ matched: { 'scene-a': 1, 'scene-c': 3 }, removed: [2] });
    expect(pairs([A, doc('scene-new', 'New.'), B, C], MADE)).toEqual({ matched: { 'scene-a': 1, 'scene-b': 2, 'scene-c': 3 }, removed: [] });
  });

  it('goes by the words before the id', () => {
    const moved = [doc('scene-a', 'Other.'), doc('scene-b', 'One.')];
    expect(pairs(moved, [made('scene-a', 1), made('scene-b', 2)])).toEqual({ matched: { 'scene-b': 1 }, removed: [2] });
  });

  it('goes by the id when the words changed, also when they are gone', () => {
    expect(pairs([doc('scene-a', 'Other.'), doc('scene-b', '')], MADE).matched).toEqual({ 'scene-a': 1, 'scene-b': 2 });
  });

  it('goes by the title only for an old version, and never by a blank one', () => {
    const renamed = [doc('scene-x', 'Other.', { title: ' Made  1 ' })];
    expect(pairs(renamed, [made(null, 1)]).matched).toEqual({ 'scene-x': 1 });
    expect(pairs(renamed, [made('scene-a', 1)])).toEqual({ matched: {}, removed: [1] });
    expect(pairs([doc('scene-x', 'Other.', { title: ' ' })], [made(null, 1, 1, '')]).matched).toEqual({});
  });
});

describe('sceneStates', () => {
  const SCENES = [
    doc('scene-a', `${TEXTS[0]} ${TEXTS[1]}`, { title: 'In the warehouse', shows: 'Where an order starts.' }),
    doc('scene-b', `${TEXTS[2]} ${TEXTS[3]}`, { title: 'On the road' }),
  ];
  const BOARD = {
    version: versionOf({
      scenes: [
        { sceneId: 'scene-a', title: 'In the warehouse', shows: 'Where an order starts.', first: 1, last: 2, answerSceneId: 'warehouse' },
        { sceneId: 'scene-b', title: 'On the road', shows: '', first: 3, last: 4, answerSceneId: 'delivery' },
      ],
    }),
    project: PROJECT,
  };
  const NONE = { notes: [], approvals: [] };
  const now = (scenes: StoryboardScene[], format: StoryFormat = DEFAULT_STORY_FORMAT) => ({ scenes, format });
  const approve = (versionId: string, ...frames: string[]): StoryboardApproval[] => frames.map((frameId) => ({ versionId, frameId, at: AT }));
  const states = (scenes: StoryboardScene[], marks: Parameters<typeof sceneStates>[2] = NONE) => sceneStates(now(scenes), BOARD, marks).scenes.map(({ state }) => state);
  const changed = (over: Partial<StoryboardScene>) => [{ ...(SCENES[0] as StoryboardScene), ...over }, SCENES[1] as StoryboardScene];

  it('has no key frames anywhere without a version', () => {
    const { scenes, removed } = sceneStates(now([...SCENES, doc('scene-c', ' ')]), null, NONE);
    expect(scenes.map(({ state, made: one, frames }) => [state, one, frames])).toEqual([
      ['no-key-frames', null, []],
      ['no-key-frames', null, []],
      ['no-words', null, []],
    ]);
    expect(removed).toEqual([]);
  });

  it('names the key frames of each scene and counts the approved ones', () => {
    const { scenes } = sceneStates(now(SCENES), BOARD, { notes: [], approvals: [...approve('v1', 'p1', 'p2', 'p3'), ...approve('v2', 'p4')] });
    expect(scenes).toMatchObject([
      { sceneId: 'scene-a', state: 'approved', segments: 2, frames: ['p1', 'p2'], approved: 2 },
      { sceneId: 'scene-b', state: 'needs-review', segments: 2, frames: ['p3', 'p4'], approved: 1 },
    ]);
  });

  it('sees other words and another description, not a new title nor blank lines', () => {
    expect(states(changed({ title: 'Another title' }))).toEqual(['needs-review', 'needs-review']);
    expect(states(changed({ shows: '\n Where an order starts. \n\n' }))[0]).toBe('needs-review');
    expect(states(changed({ shows: 'A shelf.' }))[0]).toBe('script-changed');
    expect(states(changed({ speech: 'Other words.' }), { notes: [], approvals: approve('v1', 'p1', 'p2') })[0]).toBe('script-changed');
  });

  it('keeps what a scene has when its words are deleted, and names what the script lost', () => {
    expect(sceneStates(now(changed({ speech: '' })), BOARD, NONE).scenes[0]).toMatchObject({ state: 'no-words', segments: 0, frames: ['p1', 'p2'], made: { answerSceneId: 'warehouse' } });
    const { scenes, removed } = sceneStates(now([SCENES[1] as StoryboardScene, doc('scene-c', 'New words.')]), BOARD, NONE);
    expect(scenes.map(({ state }) => state)).toEqual(['needs-review', 'no-key-frames']);
    expect(removed.map(({ answerSceneId }) => answerSceneId)).toEqual(['warehouse']);
  });

  it('counts the notes on a scene and its key frames, not on the story nor of another version', () => {
    const note = (scope: StoryboardNote['scope'], target?: string, versionId = 'v1'): StoryboardNote => ({ id: `n-${scope}-${versionId}`, scope, ...(target ? { target } : {}), versionId, text: 'Calmer', at: AT });
    const notes = [note('scene', 'warehouse'), note('frame', 'p2'), note('story'), note('frame', 'p1', 'v2'), note('key-visual', 'parcel')];
    expect(sceneStates(now(SCENES), BOARD, { notes, approvals: [] }).scenes.map((one) => one.notes)).toEqual([2, 0]);
  });

  describe('what changed', () => {
    const LEFT: Staging = { kind: 'beside', side: 'left' };
    const CONTENT: Staging = { kind: 'content' };
    const wide = (staging: Staging): StoryFormat => ({ shape: '16:9', staging });
    /** The board made with the speaker on the left in both scenes. */
    const layout: StoryLayout = { shape: '16:9', scenes: [{ first: 1, last: 2, staging: LEFT }, { first: 3, last: 4, staging: LEFT }] };
    const STAGED = { ...BOARD, version: { ...BOARD.version, input: { ...BOARD.version.input, layout } } };
    const found = (scenes: StoryboardScene[], format: StoryFormat, board = BOARD, marks: Parameters<typeof sceneStates>[2] = NONE) => sceneStates(now(scenes, format), board, marks).scenes.map(({ state, changes }) => [state, ...changes]);
    const SAME = ['needs-review'];
    const LAYOUT = ['script-changed', 'layout'];

    it('is nothing in a plain storyboard, also from before versions had a layout', () => {
      expect(found(SCENES, DEFAULT_STORY_FORMAT)).toEqual([SAME, SAME]);
      expect(found(SCENES, wide(LEFT), STAGED)).toEqual([SAME, SAME]);
    });

    it('is the usual layout for every scene without its own', () => {
      expect(found(SCENES, wide(LEFT))).toEqual([LAYOUT, LAYOUT]);
      expect(found(changed({ staging: CONTENT }), wide(LEFT))).toEqual([SAME, LAYOUT]);
      expect(found(SCENES, wide(CONTENT), STAGED)).toEqual([LAYOUT, LAYOUT]);
    });

    it("is one scene's own layout, not one like the usual one", () => {
      expect(found(changed({ staging: { kind: 'speaker' } }), DEFAULT_STORY_FORMAT)).toEqual([LAYOUT, SAME]);
      expect(found(changed({ staging: LEFT }), wide(LEFT), STAGED)).toEqual([SAME, SAME]);
    });

    it('sees another room of the story, not the default one written out nor one stored on a scene', () => {
      expect(found(SCENES, wide({ ...LEFT, share: 60 }), STAGED)).toEqual([SAME, SAME]);
      expect(found(changed({ staging: { ...LEFT, share: 70 } }), wide(LEFT), STAGED)).toEqual([SAME, SAME]);
      expect(found(SCENES, wide({ ...LEFT, share: 70 }), STAGED)).toEqual([LAYOUT, LAYOUT]);
    });

    it('is another room of the story also for a scene with its own side', () => {
      const own = changed({ staging: { kind: 'beside', side: 'right' } });
      const scenes = layout.scenes.map((entry, index) => (index === 0 ? { ...entry, staging: { kind: 'beside' as const, side: 'right' as const } } : entry));
      const made = { ...BOARD, version: { ...BOARD.version, input: { ...BOARD.version.input, layout: { ...layout, scenes } } } };
      expect(found(own, wide(LEFT), made)).toEqual([SAME, SAME]);
      expect(found(own, wide({ ...LEFT, share: 70 }), made)).toEqual([LAYOUT, LAYOUT]);
    });

    it('leaves out the description of a scene that the speaker fills, now and in the version', () => {
      const [first, ...others] = layout.scenes;
      const speaking = { ...layout, scenes: [{ first: 1, last: 2, staging: { kind: 'speaker' as const } }, ...others] };
      const made = { ...BOARD, version: { ...BOARD.version, input: { ...BOARD.version.input, layout: speaking } } };
      expect(first?.last).toBe(2);
      expect(found(changed({ staging: { kind: 'speaker' }, shows: 'A photo of me.' }), wide(LEFT), made)).toEqual([SAME, SAME]);
      expect(found(changed({ shows: 'A shelf.' }), wide(LEFT), made)).toEqual([['script-changed', 'shows', 'layout'], SAME]);
      expect(found(changed({ staging: { kind: 'speaker' }, speech: 'Other words.' }), wide(LEFT), made)).toEqual([['script-changed', 'words'], SAME]);
    });

    it('compares the layout as it is used in the shape', () => {
      expect(found(SCENES, wide({ kind: 'stacked', speaker: 'bottom' }), STAGED)).toEqual([SAME, SAME]);
    });

    it('names everything that changed', () => {
      expect(found(changed({ speech: 'Other words.', shows: 'A shelf.', staging: LEFT }), DEFAULT_STORY_FORMAT)).toEqual([['script-changed', 'words', 'shows', 'layout'], SAME]);
    });

    it('names another shape without the layout, which goes with it', () => {
      const tall: StoryFormat = { shape: '9:16', staging: { kind: 'stacked', speaker: 'top' } };
      expect(found(SCENES, tall)).toEqual([['script-changed', 'shape'], ['script-changed', 'shape']]);
      expect(found(changed({ speech: 'Other words.' }), tall)[0]).toEqual(['script-changed', 'shape', 'words']);
    });

    it('is nothing for a scene without words or key frames, and comes before an approval', () => {
      expect(found([...changed({ speech: '', staging: LEFT }), doc('scene-c', 'New words.', { staging: LEFT })], DEFAULT_STORY_FORMAT)).toEqual([['no-words'], SAME, ['no-key-frames']]);
      const approvals = approve('v1', 'p1', 'p2');
      expect(found(changed({ staging: LEFT }), DEFAULT_STORY_FORMAT, BOARD, { notes: [], approvals })[0]).toEqual(LAYOUT);
      expect(found(SCENES, DEFAULT_STORY_FORMAT, BOARD, { notes: [], approvals })[0]).toEqual(['approved']);
    });
  });
});
