import { resolveTimeline } from './timeline';
import type { HoldSegment, Project, SnapshotKind, Timeline, VoiceBeat } from './types';
import { heardWords } from './voice/project-voice';

/** One beat on the storyline, with the time its picture is held. */
export interface OutlineBeat {
  beatId: string;
  sceneId: string;
  snapshotId: string;
  title: string;
  kind: SnapshotKind;
  /** Start of the hold. A joined beat reports the hold it shares with the scene before. */
  startSeconds: number;
  durationSeconds: number;
  /** First beat of a scene that keeps the previous scene's last picture. It has no hold of its own. */
  joined: boolean;
  /** Step mode stops here: a key snapshot that is not a join. With a voice, not in the middle of a line either. */
  isStop: boolean;
  /** Only with a voice: start of the beat's time, with the move into its picture. */
  enterSeconds?: number;
  /** Only with a voice: where a step rests, at the end of the spoken line. */
  restSeconds?: number;
}

export interface OutlineScene {
  sceneId: string;
  title: string;
  startSeconds: number;
  endSeconds: number;
  beats: OutlineBeat[];
}

export interface StorylineOutline {
  durationSeconds: number;
  scenes: OutlineScene[];
  /** Every stop in order. A return to an earlier key snapshot is a stop again. */
  stops: OutlineBeat[];
}

/**
 * The story as the author and the audience read it: scenes, their beats, which
 * beats are key snapshots, and when each picture is held.
 */
export function storylineOutline(project: Project): StorylineOutline {
  const timeline = resolveTimeline(project);
  const voiceTimes = project.voice ? voiceTimesOf(project.voice.beats, timeline) : null;
  const holds = new Map<string, HoldSegment>();
  for (const segment of timeline.segments) {
    if (segment.kind === 'hold') holds.set(segment.beatId, segment);
  }
  const snapshots = new Map(project.story.snapshots.map((snapshot) => [snapshot.id, snapshot]));
  const isKey = (snapshotId: string): boolean => (snapshots.get(snapshotId)?.kind ?? 'key') === 'key';
  const voiceStops = project.voice ? voiceStopsOf(project.voice.beats, timeline, isKey) : null;
  let lastHold: HoldSegment | null = null;
  let sceneStart = 0;

  const scenes = project.story.sceneIds.map((sceneId, sceneIndex): OutlineScene => {
    const scene = project.story.scenes[sceneId];
    const beats = (scene?.beats ?? []).map((beat): OutlineBeat => {
      const hold = holds.get(beat.id);
      const shared = hold ?? lastHold;
      if (hold) lastHold = hold;
      const snapshot = snapshots.get(beat.snapshotId);
      const kind = snapshot?.kind ?? 'key';
      return {
        beatId: beat.id,
        sceneId,
        snapshotId: beat.snapshotId,
        title: snapshot?.title ?? beat.snapshotId,
        kind,
        startSeconds: shared?.startSeconds ?? 0,
        durationSeconds: shared?.durationSeconds ?? 0,
        joined: !hold,
        isStop: !!hold && kind === 'key' && (voiceStops?.has(beat.id) ?? true),
        ...(shared ? voiceTimes?.get(shared.beatId) : undefined),
      };
    });
    const last = beats[beats.length - 1];
    const endSeconds = last ? last.startSeconds + last.durationSeconds : sceneStart;
    const outline = {
      sceneId,
      title: scene?.title ?? `Scene ${sceneIndex + 1}`,
      startSeconds: sceneStart,
      endSeconds,
      beats,
    };
    sceneStart = endSeconds;
    return outline;
  });

  return {
    durationSeconds: timeline.durationSeconds,
    scenes,
    stops: scenes.flatMap((scene) => scene.beats.filter((beat) => beat.isStop)),
  };
}

type VoiceTimes = Required<Pick<OutlineBeat, 'enterSeconds' | 'restSeconds'>>;

/**
 * Per hold, when its beat starts and where a step rests on it. A voice speaks
 * the line while the picture moves, so a step that stopped at the start of the
 * hold would cut the sentence: it rests at the end of the line instead.
 */
function voiceTimesOf(beats: readonly VoiceBeat[], { segments }: Timeline): Map<string, VoiceTimes> {
  const listed = new Set(beats.map((beat) => beat.beatId));
  const times = new Map<string, VoiceTimes>();
  let enterSeconds = 0;
  segments.forEach((segment, index) => {
    if (segment.kind !== 'hold') return;
    const end = segment.startSeconds + segment.durationSeconds;
    const isLast = index === segments.length - 1;
    times.set(segment.beatId, { enterSeconds, restSeconds: isLast ? end : end - Math.min(INSIDE_HOLD, segment.durationSeconds / 2) });
    if (index === 0 || listed.has(segment.beatId)) enterSeconds = end;
  });
  return times;
}

/**
 * The holds where a step may rest with a voice. A still that the voice does not
 * list (a camera move without a line) is passed in the middle of the next line.
 * A line that runs on into a picture without words is no place to rest either:
 * its last word is spoken there, so the step goes on and rests on that picture,
 * or on the one after it when the line runs on even further.
 */
function voiceStopsOf(beats: readonly VoiceBeat[], { segments }: Timeline, isKey: (snapshotId: string) => boolean): Set<string> {
  const voiceOf = new Map(beats.map((beat) => [beat.beatId, beat]));
  const last = segments[segments.length - 1];
  const holds = segments.flatMap((segment) => (segment.kind === 'hold' && (segment === last || voiceOf.has(segment.beatId)) ? [segment] : []));
  let spokenUntil = 0;
  const rests = holds.filter((hold, index) => {
    spokenUntil = heardWords(voiceOf.get(hold.beatId)).at(-1)?.endSeconds ?? spokenUntil;
    const next = holds[index + 1];
    const isNextSilent = next !== undefined && isKey(next.snapshotId) && heardWords(voiceOf.get(next.beatId)).length === 0;
    return !isNextSilent || spokenUntil <= hold.startSeconds + hold.durationSeconds + ROUNDING;
  });
  return new Set(rests.map((hold) => hold.beatId));
}

/** A key beat and the interim beats that lead up to it, as the storyboard shows them. */
export interface KeySnapshotGroup {
  key: OutlineBeat;
  /** Interim beats before the key beat, in order; interim beats after a scene's last key beat join that last group. */
  interim: OutlineBeat[];
}

/**
 * Groups a scene's beats by key snapshot: each key beat with the interim beats
 * that animate towards it. A scene with no key beat gives no groups.
 */
export function keySnapshotGroups(scene: OutlineScene): KeySnapshotGroup[] {
  const groups: KeySnapshotGroup[] = [];
  let pending: OutlineBeat[] = [];
  for (const beat of scene.beats) {
    if (beat.kind === 'key') {
      groups.push({ key: beat, interim: pending });
      pending = [];
    } else {
      pending.push(beat);
    }
  }
  const last = groups.at(-1);
  if (last && pending.length > 0) groups[groups.length - 1] = { ...last, interim: [...last.interim, ...pending] };
  return groups;
}

const ROUNDING = 1e-6;

/** Small step inside a hold, so a paused jump lands on the still rather than the move before it. */
const INSIDE_HOLD = 0.05;

/** Playhead time at which step mode rests on a stop. With a voice, the end of its line. */
export function stopTime(stop: OutlineBeat): number {
  return stop.restSeconds ?? stop.startSeconds + Math.min(INSIDE_HOLD, stop.durationSeconds / 2);
}

/** The next stop after `timeSeconds`, or null at the end. */
export function nextStop(outline: StorylineOutline, timeSeconds: number): OutlineBeat | null {
  return outline.stops.find((stop) => stopTime(stop) > timeSeconds + 1e-6) ?? null;
}

/**
 * Where ← goes. Held on a stop: the stop before it. Between stops: the last
 * stop passed, so a half-played move returns to the slide it left.
 */
export function previousStop(outline: StorylineOutline, timeSeconds: number): OutlineBeat | null {
  const passed = outline.stops.filter((stop) => stopTime(stop) <= timeSeconds + 1e-6);
  const last = passed[passed.length - 1];
  if (!last) return outline.stops[0] ?? null;
  // With a voice the last stop rests at the very end of its hold.
  const isResting = last.restSeconds !== undefined && Math.abs(timeSeconds - last.restSeconds) <= 1e-6;
  const holding = isResting || timeSeconds < last.startSeconds + last.durationSeconds;
  if (!holding) return last;
  return passed[passed.length - 2] ?? last;
}
