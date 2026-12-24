import { describe, expect, it } from 'vitest';
import { compileScript, joinVoice, matchVoice, projectDuration, storyLines, voiceTranscript, type JoinedVoice, type JoinScene, type Project, type RecordingPart, type Transition } from '@visual-flow/story-core';
import { EMPTY_VOICE, withSceneChanges, type StoryVoice } from '@/lib/story-voice';
import type { StoryboardScene, StoryboardVersion } from '@/lib/storyboard-doc';
import type { VersionScene } from '@/lib/version-record';
import { versionVoice } from '@/lib/version-voice';
import script from '../../../scripts/uc-voice-001.script.json';

/** The story with the ids that the segments of a storyboard have: `s1` to `s<n>` for those with words. */
function numbered(project: Project): Project {
  const spoken = project.speech.segments.filter(({ text }) => text !== '').map(({ id }) => id);
  const idOf = (id: string): string => (spoken.includes(id) ? `s${spoken.indexOf(id) + 1}` : `blank-${id}`);
  const { story, speech } = project;
  const scenes = Object.fromEntries(Object.entries(story.scenes).map(([id, scene]) => [id, { ...scene, beats: scene.beats.map((beat) => ({ ...beat, speechSegmentId: idOf(beat.speechSegmentId) })) }]));
  return { ...project, speech: { ...speech, segments: speech.segments.map((segment) => ({ ...segment, id: idOf(segment.id) })) }, story: { ...story, scenes } };
}

const PROJECT = numbered(compileScript(script));
const SOUND = voiceTranscript('voice-clean-read');
/** Where the sound is cut between the four scenes of the story. */
const EDGES = [0, 10.51, 32.35, 42.62, SOUND.durationSeconds];
const LETTERS = ['a', 'b', 'c', 'd'] as const;

const part = (recordingId: string, fromSeconds: number, toSeconds: number): RecordingPart => ({ recordingId, fromSeconds, toSeconds });
const OWN = LETTERS.map((_, index) => part('r1', EDGES[index], EDGES[index + 1]));
const GENERATED = part('r2', 0, 5);
/** Scene a to d have their piece of the one sound. */
const VOICE: StoryVoice = {
  ...EMPTY_VOICE,
  recordings: [
    { id: 'r1', source: 'microphone', name: 'Take', durationSeconds: SOUND.durationSeconds },
    { id: 'r2', source: 'generated', name: 'Scene 1', durationSeconds: 5, spokenText: 'Hello.', voiceName: 'Kore' },
  ],
  recordingsMade: 2,
  scenes: Object.fromEntries(LETTERS.map((letter, index) => [`scene-${letter}`, { own: [OWN[index]], use: 'own' as const }])),
};

/** The spoken lines of each scene of the story. */
const LINES = PROJECT.story.sceneIds.map((id) => {
  const beats = new Set(PROJECT.story.scenes[id].beats.map((beat) => beat.id));
  return storyLines(PROJECT).filter(({ beatId, text }) => beats.has(beatId) && text !== '').map(({ text }) => text);
});
const SCRIPT: StoryboardScene[] = LETTERS.map((letter, index) => ({ id: `scene-${letter}`, title: `Title ${letter}`, shows: '', speech: LINES[index].join('\n') }));

/** A version whose scenes are these of the story (by number), in this order. */
function versionOf(order: readonly number[] = [0, 1, 2, 3], over: Partial<StoryboardVersion> = {}): StoryboardVersion {
  let last = 0;
  const scenes = order.map((index): VersionScene => {
    const first = last + 1;
    last += LINES[index].length;
    return { sceneId: SCRIPT[index].id, title: SCRIPT[index].title, shows: '', first, last, answerSceneId: PROJECT.story.sceneIds[index] };
  });
  return {
    id: 'v1',
    createdAt: '2026-12-24T10:00:00.000Z',
    mode: 'storyboard',
    input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: order.flatMap((index) => LINES[index]) }, guide: { core: 'c', version: 'g', params: [], notes: [] } },
    answerFile: 'v1.answer.json',
    projectFile: 'v1.project.json',
    promptFile: null,
    costUsd: null,
    seconds: 1,
    scenes,
    ...over,
  };
}
const withScenes = (change: (scene: VersionScene, index: number) => VersionScene): StoryboardVersion => versionOf(undefined, { scenes: versionOf().scenes?.map(change) });

/** The story with its scenes in another order, and a move between pictures that did not follow each other. */
function reordered(order: readonly number[]): Project {
  const { story } = PROJECT;
  const sceneIds = order.map((index) => story.sceneIds[index]);
  const stills = sceneIds.map((id) => story.scenes[id].beats.map(({ snapshotId }) => snapshotId));
  const moves = stills.slice(1).map((next, index): Transition => ({ id: `new-${index}`, fromSnapshotId: stills[index].at(-1) ?? '', toSnapshotId: next[0], durationSeconds: 1, ease: 'settle', path: 'straight' }));
  const isThere = (move: Transition): boolean => story.transitions.some((one) => one.fromSnapshotId === move.fromSnapshotId && one.toSnapshotId === move.toSnapshotId);
  return { ...PROJECT, story: { ...story, sceneIds, transitions: [...story.transitions, ...moves.filter((move) => !isThere(move))] } };
}

const partsOf = (scenes: readonly JoinScene[] | null): (readonly RecordingPart[])[] | undefined => scenes?.map(({ parts }) => parts);
const [A, B, C, D] = SCRIPT;

describe('the parts of a version', () => {
  it('come in its own order, whatever the script did since', () => {
    const added: StoryboardScene = { ...A, id: 'scene-new', speech: 'Something new.' };
    const voice = withSceneChanges(VOICE, { 'scene-new': { own: [part('r1', 1, 2)] } });
    for (const now of [SCRIPT, [D, B, A, C], [A, C, D], [], [A, added, B, C, D]]) expect(partsOf(versionVoice(versionOf(), PROJECT, now, voice))).toEqual(OWN.map((one) => [one]));
    expect(partsOf(versionVoice(versionOf([0, 2, 1, 3]), reordered([0, 2, 1, 3]), SCRIPT, VOICE))).toEqual([[OWN[0]], [OWN[2]], [OWN[1]], [OWN[3]]]);
  });

  it('are those of the original for a copy of a scene', () => {
    const copied = withScenes((scene, index) => (index === 1 ? { ...scene, sceneId: 'scene-copy' } : scene));
    const voice = withSceneChanges(VOICE, { 'scene-copy': { own: [OWN[0]] } });
    expect(partsOf(versionVoice(copied, PROJECT, SCRIPT, voice))).toEqual([[OWN[0]], [OWN[0]], [OWN[2]], [OWN[3]]]);
  });

  it('are found by the words for a version without scene ids', () => {
    const asNull = withScenes((scene) => ({ ...scene, sceneId: null, title: 'Made' }));
    const { scenes: _scenes, ...old } = versionOf();
    for (const version of [asNull, old]) {
      expect(partsOf(versionVoice(version, PROJECT, [D, C, B, A], VOICE))).toEqual(OWN.map((one) => [one]));
      const changed = [A, { ...B, speech: 'Quite other words.' }, C, D];
      expect(partsOf(versionVoice(version, PROJECT, changed, VOICE))).toEqual([[OWN[0]], [], [OWN[2]], [OWN[3]]]);
    }
  });

  it('are those of the used kind', () => {
    const both = withSceneChanges(VOICE, { 'scene-a': { generated: [GENERATED] } });
    expect(partsOf(versionVoice(versionOf(), PROJECT, SCRIPT, both))?.[0]).toEqual([OWN[0]]);
    const switched = withSceneChanges(both, { 'scene-a': { use: 'generated' } });
    expect(partsOf(versionVoice(versionOf(), PROJECT, SCRIPT, switched))?.[0]).toEqual([GENERATED]);
  });
});

describe('the scenes of a version', () => {
  it('are null when they cannot be worked out', () => {
    const { scenes: _scenes, ...old } = versionOf();
    const other = { ...old, input: { ...old.input, script: { segments: ['One.', 'Two.'] } } };
    expect(versionVoice(other, PROJECT, SCRIPT, VOICE)).toBeNull();
  });

  it('are silent when the version does not name them', () => {
    const version = withScenes((scene, index) => (index === 1 ? { ...scene, answerSceneId: 'elsewhere' } : scene));
    expect(partsOf(versionVoice(version, PROJECT, SCRIPT, VOICE))).toEqual([[OWN[0]], [], [OWN[2]], [OWN[3]]]);
  });

  it('are together as long as the story without a voice, also when it has one', () => {
    const voice = matchVoice(PROJECT, SOUND)?.voice;
    const lengths = (project: Project): number[] => versionVoice(versionOf(), project, SCRIPT, EMPTY_VOICE)?.map(({ silentSeconds }) => silentSeconds) ?? [];
    expect(projectDuration({ ...PROJECT, voice })).not.toBeCloseTo(projectDuration(PROJECT), 1);
    expect(lengths(PROJECT).reduce((sum, length) => sum + length, 0)).toBeCloseTo(projectDuration(PROJECT), 9);
    expect(lengths(PROJECT).every((length) => length > 0)).toBe(true);
    expect(lengths({ ...PROJECT, voice })).toEqual(lengths(PROJECT));
  });

  it('take no time without a hold of their own', () => {
    const { story } = PROJECT;
    const last = story.scenes[story.sceneIds[3]].beats[0];
    const joined: Project = { ...PROJECT, story: { ...story, sceneIds: [...story.sceneIds, 'join'], scenes: { ...story.scenes, join: { id: 'join', title: 'Join', beats: [{ ...last, id: 'join-beat' }] } } } };
    expect(versionVoice(versionOf(), joined, SCRIPT, VOICE)?.[4]).toEqual({ parts: [], silentSeconds: 0 });
  });
});

describe('from a version to the time of its pictures', () => {
  /** When the first word of each beat is said, by beat. */
  const firstWords = (project: Project, { transcript }: Pick<JoinedVoice, 'transcript'>): Map<string, number> =>
    new Map(matchVoice(project, transcript)?.voice.beats.flatMap(({ beatId, words = [] }) => (words.length > 0 ? [[beatId, words[0].startSeconds] as const] : [])));

  it('gives the beats of the one sound', () => {
    const joined = joinVoice(versionVoice(versionOf(), PROJECT, SCRIPT, VOICE) ?? [], { r1: SOUND });
    expect(matchVoice(PROJECT, joined.transcript)).toEqual(matchVoice(PROJECT, SOUND));
  });

  it('gives every scene its own words after two change places', () => {
    const order = [0, 2, 1, 3];
    const project = reordered(order);
    const joined = joinVoice(versionVoice(versionOf(order), project, order.map((index) => SCRIPT[index]), VOICE) ?? [], { r1: SOUND });
    expect(joined.runs.map(({ fromSeconds }) => fromSeconds)).toEqual(order.map((index) => EDGES[index]));
    /** A time of the joined sound in the recording. */
    const inRecording = (time: number): number => {
      const run = joined.runs.findLast(({ startSeconds }) => startSeconds <= time);
      return run === undefined ? time : time - run.startSeconds + run.fromSeconds;
    };
    const [before, after] = [firstWords(PROJECT, { transcript: SOUND }), firstWords(project, joined)];
    expect(before.size).toBe(LINES.flat().length);
    expect(after.size).toBe(before.size);
    for (const [beatId, time] of after) expect(inRecording(time), beatId).toBeCloseTo(before.get(beatId) ?? -1, 6);
  });
});
