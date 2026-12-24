import { assignmentSteps, splitSegments, type RecordedWords, type RecordingPart, type UnusedPart } from '@visual-flow/story-core';
import { hasSpokenWord } from '@/lib/speech-pieces';
import { sceneVoiceState, type Recording, type SceneVoiceChanges, type SceneVoiceState, type VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { sceneStats } from '@/lib/storyboard-scenes';

/** Which scenes some recordings would voice. Nothing is changed here: the author sees it first. Client-safe. */
export interface ProposalRow {
  sceneId: string;
  /** Its place in the script, from 0. */
  position: number;
  parts: RecordingPart[];
  seconds: number;
  /** How the scene would stand with these parts. */
  state: SceneVoiceState;
  /** 'own': the scene has other parts of the author, used or kept. 'generated': it uses a generated voice, which is kept. */
  replaces: 'own' | 'generated' | null;
  /** Ticked when the question opens. */
  isTicked: boolean;
}

export interface VoiceProposal {
  /** In script order. */
  rows: ProposalRow[];
  unused: UnusedPart[];
  /** Places of chosen scenes that were not heard. */
  notHeard: number[];
}

/** `sceneIds`: the scenes the author chose to record; null for files: any scene. */
export interface ProposalBatch {
  recordingIds: readonly string[];
  sceneIds: readonly string[] | null;
}

/** The rule for the first ticks: an own voice is only replaced at once where the author chose the scene to record it. */
const isTickedAtFirst = (replaces: ProposalRow['replaces'], isChosen: boolean): boolean => replaces !== 'own' || isChosen;

export function voiceProposal(scenes: readonly StoryboardScene[], view: VoiceView, batch: ProposalBatch): VoiceProposal {
  const steps = proposalSteps(scenes, view, batch);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** `voiceProposal` with a stop between two recordings, so that a page can draw and answer meanwhile. */
export function* proposalSteps(scenes: readonly StoryboardScene[], view: VoiceView, { recordingIds, sceneIds }: ProposalBatch): Generator<void, VoiceProposal, void> {
  const chosen = sceneIds === null ? null : new Set(sceneIds);
  if (chosen?.size === 1) {
    const [sceneId] = chosen;
    const row = wholeRow(scenes, view, recordingIds, sceneId);
    const rows = row === null ? [] : [row];
    return { rows, unused: [], notHeard: notHeard(scenes, chosen, rows) };
  }
  const offered = chosen === null ? scenes : scenes.filter(({ id }) => chosen.has(id));
  const { scenes: heard, unused } = yield* assignmentSteps(
    offered.map((scene) => ({ sceneId: scene.id, lines: sceneStats(scene).segments, hasOwnVoice: ownParts(view, scene.id).length > 0 })),
    recordedWords(view, recordingIds),
  );
  const rows = heard.flatMap(({ sceneId, parts }) => rowOf(scenes, view, { sceneId, parts, isChosen: chosen !== null }) ?? []);
  return { rows, unused, notHeard: chosen === null ? [] : notHeard(scenes, chosen, rows) };
}

/** The row of a scene that is to have the whole recordings, whatever was said. Null without the scene, or without words in any recording. */
export function wholeRow(scenes: readonly StoryboardScene[], view: VoiceView, recordingIds: readonly string[], sceneId: string): ProposalRow | null {
  const parts = withWords(view, recordingIds).map(({ id, durationSeconds }): RecordingPart => ({ recordingId: id, fromSeconds: 0, toSeconds: durationSeconds }));
  return parts.length === 0 ? null : rowOf(scenes, view, { sceneId, parts, isChosen: true });
}

/** Only the author's own voice changes: a generated one is kept, and so is every recording. */
export function proposalChanges(rows: readonly ProposalRow[], ticked: ReadonlySet<string>): SceneVoiceChanges {
  return Object.fromEntries(rows.filter(({ sceneId }) => ticked.has(sceneId)).map(({ sceneId, parts }) => [sceneId, { own: parts, use: 'own' as const }]));
}

/** The recordings that are still there and have words, in the order given. */
function withWords({ voice, transcripts }: VoiceView, recordingIds: readonly string[]): Recording[] {
  return [...new Set(recordingIds)].flatMap((recordingId) => {
    const hasWords = Object.hasOwn(transcripts, recordingId) && transcripts[recordingId].words.length > 0;
    return hasWords ? voice.recordings.filter(({ id }) => id === recordingId) : [];
  });
}

const recordedWords = (view: VoiceView, recordingIds: readonly string[]): RecordedWords[] =>
  withWords(view, recordingIds).map(({ id }) => ({ recordingId: id, transcript: view.transcripts[id] }));

/** What one scene is to get. */
interface Offer {
  sceneId: string;
  parts: RecordingPart[];
  /** The author chose the scene to record it. */
  isChosen: boolean;
}

function rowOf(scenes: readonly StoryboardScene[], view: VoiceView, { sceneId, parts, isChosen }: Offer): ProposalRow | null {
  const position = scenes.findIndex(({ id }) => id === sceneId);
  if (position < 0) return null;
  const voice = { ...view.voice, scenes: { ...view.voice.scenes, [sceneId]: { own: parts, use: 'own' as const } } };
  const replaces = replacedBy(view, sceneId, parts);
  return {
    sceneId,
    position,
    parts,
    seconds: parts.reduce((sum, { fromSeconds, toSeconds }) => sum + toSeconds - fromSeconds, 0),
    state: sceneVoiceState({ ...view, voice }, sceneId, sceneStats(scenes[position]).segments),
    replaces,
    isTicked: isTickedAtFirst(replaces, isChosen),
  };
}

/** The parts of the author, used or kept. */
const ownParts = ({ voice }: VoiceView, sceneId: string): readonly RecordingPart[] => (Object.hasOwn(voice.scenes, sceneId) ? (voice.scenes[sceneId].own ?? []) : []);

function replacedBy({ voice }: VoiceView, sceneId: string, parts: readonly RecordingPart[]): ProposalRow['replaces'] {
  const before = Object.hasOwn(voice.scenes, sceneId) ? voice.scenes[sceneId] : undefined;
  if (before === undefined) return null;
  if (before.own === undefined || before.own.length === 0) return before.use === 'generated' ? 'generated' : null;
  return hasSameParts(before.own, parts) ? null : 'own';
}

const hasSameParts = (a: readonly RecordingPart[], b: readonly RecordingPart[]): boolean =>
  a.length === b.length &&
  a.every(({ recordingId, fromSeconds, toSeconds }, index) => recordingId === b[index].recordingId && fromSeconds === b[index].fromSeconds && toSeconds === b[index].toSeconds);

/** Scenes without words are left out: there was nothing to say. */
function notHeard(scenes: readonly StoryboardScene[], chosen: ReadonlySet<string>, rows: readonly ProposalRow[]): number[] {
  const heard = new Set(rows.map(({ sceneId }) => sceneId));
  return scenes.flatMap(({ id, speech }, position) => (chosen.has(id) && !heard.has(id) && splitSegments(speech).some(({ text }) => hasSpokenWord(text)) ? [position] : []));
}
