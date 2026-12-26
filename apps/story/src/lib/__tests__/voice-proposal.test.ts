import type { RecordingPart, SpokenWord } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { withSceneChanges, type Recording, type SceneVoice, type VoiceView } from '../story-voice';
import type { StoryboardScene } from '../storyboard-doc';
import { proposalChanges, proposalSteps, voiceProposal, wholeRow } from '../voice-proposal';

const SPEECHES = ['Red apples grow here.', 'Yellow taxis wait outside.', 'Seven sailors crossed the ocean.', 'Purple mountains touch clouds.', 'Our budget doubled last year.'];
const sceneOf = (speech: string, index: number): StoryboardScene => ({ id: `scene-${index + 1}`, title: '', shows: '', speech });
const SCENES = SPEECHES.map(sceneOf);

/** Half a second per word, without pauses. */
const say = (text: string): SpokenWord[] => text.split(' ').map((word, index) => ({ text: word, startSeconds: index / 2, endSeconds: (index + 1) / 2 }));
const lengthOf = (text: string): number => say(text).length / 2;
const own = (id: string, durationSeconds: number): Recording => ({ id, source: 'sound-file', name: `${id}.mp3`, durationSeconds });
const GENERATED: Recording = { id: 'r9', source: 'generated', name: 'Scene', durationSeconds: 5, spokenText: SPEECHES[0], voiceName: 'Sulafat' };
const part = (recordingId: string, fromSeconds: number, toSeconds: number): RecordingPart => ({ recordingId, fromSeconds, toSeconds });
const made: RecordingPart[] = [part('r9', 0, 5)];

/** Own recordings by what is said in them. */
function viewOf(said: Record<string, string>, scenes: Record<string, SceneVoice> = {}): VoiceView {
  const entries = Object.entries(said);
  return {
    voice: { schema: 1, recordings: [...entries.map(([id, text]) => own(id, lengthOf(text))), GENERATED], recordingsMade: 9, scenes },
    transcripts: Object.fromEntries(entries.map(([id, text]) => [id, { words: say(text), durationSeconds: lengthOf(text) }])),
  };
}
const filesOf = (...recordingIds: string[]) => ({ recordingIds, sceneIds: null });
const BOTH = `${SPEECHES[0]} ${SPEECHES[1]}`;

describe('voiceProposal for files', () => {
  it('gives each scene its part of one recording', () => {
    const { rows, unused, notHeard } = voiceProposal(SCENES, viewOf({ r1: BOTH }), filesOf('r1'));
    expect(rows).toEqual([
      { sceneId: 'scene-1', position: 0, parts: [part('r1', 0, 2)], seconds: 2, state: { kind: 'fits' }, replaces: null, isTicked: true },
      { sceneId: 'scene-2', position: 1, parts: [part('r1', 2, 4)], seconds: 2, state: { kind: 'fits' }, replaces: null, isTicked: true },
    ]);
    expect(unused).toEqual([]);
    expect(notHeard).toEqual([]);
  });

  it('counts a word that differs', () => {
    const { rows } = voiceProposal(SCENES, viewOf({ r1: BOTH.replace('wait', 'stand') }), filesOf('r1'));
    expect(rows.map(({ state }) => state)).toEqual([{ kind: 'fits' }, { kind: 'differs', words: 1 }]);
  });

  it('lists what fits no scene', () => {
    const stray = 'Hello everybody can you hear me';
    const between = voiceProposal(SCENES, viewOf({ r1: `${SPEECHES[0]} ${stray} ${SPEECHES[2]}` }), filesOf('r1'));
    expect(between.rows.map(({ position }) => position)).toEqual([0, 2]);
    expect(between.unused).toEqual([{ ...part('r1', 2, 5), text: stray }]);
    const alone = voiceProposal(SCENES, viewOf({ r1: stray }), filesOf('r1'));
    expect(alone).toEqual({ rows: [], unused: [{ ...part('r1', 0, 3), text: stray }], notHeard: [] });
  });

  it('joins two recordings that each have a half of a scene', () => {
    const scenes = [sceneOf(`${SPEECHES[0]}\n${SPEECHES[1]}`, 0)];
    const { rows } = voiceProposal(scenes, viewOf({ r1: SPEECHES[0], r2: SPEECHES[1] }), filesOf('r1', 'r2'));
    expect(rows).toEqual([expect.objectContaining({ parts: [part('r1', 0, 2), part('r2', 0, 2)], seconds: 4, state: { kind: 'fits' } })]);
  });

  it('takes the later of two takes of one scene', () => {
    const { rows, unused } = voiceProposal(SCENES, viewOf({ r1: SPEECHES[0], r2: SPEECHES[0] }), filesOf('r1', 'r2'));
    expect(rows.map(({ parts }) => parts)).toEqual([[part('r2', 0, 2)]]);
    expect(unused).toEqual([{ ...part('r1', 0, 2), text: SPEECHES[0] }]);
  });
});

describe('words that stand in two scenes', () => {
  const scenes = [SPEECHES[0], SPEECHES[1], SPEECHES[0]].map(sceneOf);
  const own = { own: [part('r2', 0, 1)], use: 'own' as const };
  it.each<[string, Record<string, SceneVoice>, number]>([
    ['the first', {}, 0],
    ['the one without an own voice', { 'scene-1': own }, 2],
    ['the first when both have one', { 'scene-1': own, 'scene-3': own }, 0],
  ])('go to %s', (_, voices, position) => {
    const { rows } = voiceProposal(scenes, viewOf({ r1: SPEECHES[0], r2: SPEECHES[3] }, voices), filesOf('r1'));
    expect(rows.map((row) => row.position)).toEqual([position]);
  });
});

describe('proposalSteps', () => {
  it('stops after each recording but the last, and gives what voiceProposal gives', () => {
    const view = viewOf({ r1: SPEECHES[0], r2: SPEECHES[1], r3: SPEECHES[2] });
    const steps = proposalSteps(SCENES, view, filesOf('r1', 'r2', 'r3'));
    expect([steps.next().done, steps.next().done]).toEqual([false, false]);
    expect(steps.next()).toEqual({ done: true, value: voiceProposal(SCENES, view, filesOf('r1', 'r2', 'r3')) });
  });
});

describe('what a row replaces, and its tick', () => {
  const other = [part('r2', 0, 1)];
  const same = [part('r1', 0, 2)];
  it.each<[string, SceneVoice | null, 'own' | 'generated' | null, boolean]>([
    ['no voice', null, null, true],
    ['a generated voice', { generated: made, use: 'generated' }, 'generated', true],
    ['an own voice', { own: other, use: 'own' }, 'own', false],
    ['an own voice kept beside a generated one', { own: other, generated: made, use: 'generated' }, 'own', false],
    ['the same parts', { own: same, use: 'own' }, null, true],
  ])('with %s', (_, voice, replaces, isTicked) => {
    const view = viewOf({ r1: SPEECHES[0], r2: SPEECHES[3] }, voice === null ? {} : { 'scene-1': voice });
    expect(voiceProposal(SCENES, view, filesOf('r1')).rows).toEqual([expect.objectContaining({ replaces, isTicked })]);
    const chosen = { recordingIds: ['r1'], sceneIds: ['scene-1', 'scene-2'] };
    expect(voiceProposal(SCENES, view, chosen).rows).toEqual([expect.objectContaining({ replaces, isTicked: true })]);
  });
});

describe('voiceProposal for chosen scenes', () => {
  it('gives one scene the whole recording, whatever was said', () => {
    const view = viewOf({ r1: 'We tell this in quite other words' }, { 'scene-2': { own: [part('r2', 0, 1)], use: 'own' } });
    const { rows, unused, notHeard } = voiceProposal(SCENES, view, { recordingIds: ['r1'], sceneIds: ['scene-2'] });
    expect(rows).toEqual([expect.objectContaining({ sceneId: 'scene-2', position: 1, parts: [part('r1', 0, 3.5)], state: { kind: 'differs', words: 7 }, replaces: 'own', isTicked: true })]);
    expect([unused, notHeard]).toEqual([[], []]);
  });

  it('names the scenes that were not heard, but not one without words', () => {
    const scenes = [...SCENES, sceneOf('', 5)];
    const { rows, notHeard } = voiceProposal(scenes, viewOf({ r1: BOTH }), { recordingIds: ['r1'], sceneIds: ['scene-1', 'scene-2', 'scene-3', 'scene-6'] });
    expect(rows.map(({ position }) => position)).toEqual([0, 1]);
    expect(notHeard).toEqual([2]);
  });

  it('gives nothing to a neighbour that was read but not chosen', () => {
    const view = viewOf({ r1: `${BOTH} ${SPEECHES[2]}` });
    const { rows } = voiceProposal(SCENES, view, { recordingIds: ['r1'], sceneIds: ['scene-1', 'scene-2'] });
    expect(rows.map(({ sceneId }) => sceneId)).toEqual(['scene-1', 'scene-2']);
  });
});

describe('what is missing', () => {
  it('leaves out recordings that are gone or have no words', () => {
    const view = viewOf({ r1: SPEECHES[0], r2: SPEECHES[1], r3: SPEECHES[2] });
    const { r2: _waiting, ...transcripts } = view.transcripts;
    const partly: VoiceView = { voice: view.voice, transcripts: { ...transcripts, r3: { words: [], durationSeconds: 2.5 }, r7: view.transcripts.r1 } };
    expect(voiceProposal(SCENES, partly, filesOf('r7', 'r3', 'r2', 'r1')).rows.map(({ parts }) => parts)).toEqual([[part('r1', 0, 2)]]);
    expect(wholeRow(SCENES, partly, ['r2', 'r3', 'r7'], 'scene-1')).toBeNull();
    expect(voiceProposal(SCENES, partly, { recordingIds: ['r2'], sceneIds: ['scene-1'] })).toEqual({ rows: [], unused: [], notHeard: [0] });
  });

  it('passes scenes without words, and takes no scenes at all', () => {
    const scenes = [sceneOf('', 0), sceneOf(SPEECHES[1], 1)];
    const view = viewOf({ r1: SPEECHES[1] });
    expect(voiceProposal(scenes, view, filesOf('r1')).rows.map(({ position }) => position)).toEqual([1]);
    expect(voiceProposal([], view, filesOf('r1'))).toEqual({ rows: [], unused: [expect.objectContaining({ text: SPEECHES[1] })], notHeard: [] });
  });
});

describe('wholeRow', () => {
  it('puts several recordings one after the other', () => {
    const row = wholeRow(SCENES, viewOf({ r1: 'Red apples', r2: 'grow here' }), ['r1', 'r2'], 'scene-1');
    expect(row).toMatchObject({ parts: [part('r1', 0, 1), part('r2', 0, 1)], state: { kind: 'fits' }, isTicked: true });
  });

  it('is null for a scene that is not there', () => {
    expect(wholeRow(SCENES, viewOf({ r1: SPEECHES[0] }), ['r1'], 'scene-x')).toBeNull();
  });
});

describe('proposalChanges', () => {
  it('changes the ticked scenes only, and keeps their generated voice', () => {
    const view = viewOf({ r1: BOTH }, { 'scene-1': { generated: made, use: 'generated' } });
    const before = structuredClone(view);
    const { rows } = voiceProposal(SCENES, view, filesOf('r1'));
    const changes = proposalChanges(rows, new Set(['scene-1']));
    expect(changes).toEqual({ 'scene-1': { own: [part('r1', 0, 2)], use: 'own' } });
    const after = withSceneChanges(view.voice, changes);
    expect(after.scenes).toEqual({ 'scene-1': { generated: made, own: [part('r1', 0, 2)], use: 'own' } });
    expect(after.recordings).toEqual(view.voice.recordings);
    expect(view).toEqual(before);
  });

  it('is empty without a tick', () => {
    const { rows } = voiceProposal(SCENES, viewOf({ r1: BOTH }), filesOf('r1'));
    expect(proposalChanges(rows, new Set())).toEqual({});
  });
});
