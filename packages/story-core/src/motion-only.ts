/** A story without the waits for its speech: the pictures move in, rest shortly and move on. */
import { COUNTING_SECONDS, COUNTING_SHARE } from './frame-sample';
import { resolveTimeline } from './timeline';
import type { Beat, HoldSegment, Project, Scene, Snapshot, SpeechSegment } from './types';
import { withoutVoice } from './voice/project-voice';

/** How long a picture stands when nothing in it moves. */
export const MOTION_REST_SECONDS = 0.4;

export interface MotionOnlyOptions {
  /**
   * Added to the hold of every key snapshot, after its motion, so that it can be looked at; default 0.
   * The stay is a segment without words: such a project is for playing only, `validateProject` refuses it.
   */
  keyStaySeconds?: number;
}

/** The project without the waits for its speech: no voice, and every hold as short as its own motion allows. */
export function motionOnly(project: Project, { keyStaySeconds = 0 }: MotionOnlyOptions = {}): Project {
  const silent = withoutVoice(project);
  const lengths = holdLengths(silent);
  const interim = new Set(silent.story.snapshots.filter(({ kind }) => kind === 'interim').map(({ id }) => id));
  const segments: SpeechSegment[] = [];
  const scenes: Record<string, Scene> = {};
  for (const [sceneId, scene] of Object.entries(silent.story.scenes)) {
    const beats = scene.beats.map((beat): Beat => {
      const { moreSegmentIds: _more, ...kept } = beat;
      // A beat that joins two scenes has no hold: its segment is never played, but must exist.
      const segment = { id: `motion-only:${beat.id}`, text: '', durationSeconds: lengths.get(beat.id) ?? MOTION_REST_SECONDS };
      segments.push(segment);
      if (keyStaySeconds <= 0 || interim.has(beat.snapshotId) || !lengths.has(beat.id)) return { ...kept, speechSegmentId: segment.id };
      // A segment of its own: typing and counting take a share of the first one, and would slow down in a longer one.
      const stay = { id: `motion-only-stay:${beat.id}`, text: '', durationSeconds: keyStaySeconds };
      segments.push(stay);
      return { ...kept, speechSegmentId: segment.id, moreSegmentIds: [stay.id] };
    });
    scenes[sceneId] = { ...scene, beats };
  }
  return { ...silent, speech: { ...silent.speech, segments }, story: { ...silent.story, scenes } };
}

/** The seconds of each hold, by beat: never more than it has in `silent`. */
function holdLengths(silent: Project): Map<string, number> {
  const snapshots = new Map(silent.story.snapshots.map((snapshot) => [snapshot.id, snapshot]));
  const holds = resolveTimeline(silent).segments.filter((segment): segment is HoldSegment => segment.kind === 'hold');
  const held = new Set<string>();
  return new Map(
    holds.map((hold) => {
      // As in the timeline: a still that shows again keeps its text whole and its number counted.
      const isAgain = held.has(hold.snapshotId);
      held.add(hold.snapshotId);
      const moving = isAgain ? 0 : motionSeconds(hold, snapshots.get(hold.snapshotId));
      return [hold.beatId, Math.min(hold.durationSeconds, Math.max(MOTION_REST_SECONDS, moving))];
    }),
  );
}

/**
 * How long a hold must last for the motion in its picture to keep its speed. Typing takes a share of the first segment,
 * and a count does too when the segment is short (`frame-sample.ts`).
 */
function motionSeconds(hold: HoldSegment, snapshot: Snapshot | undefined): number {
  const states = Object.values(snapshot?.states ?? {});
  const first = (hold.moreStartSeconds?.[0] ?? hold.startSeconds + hold.durationSeconds) - hold.startSeconds;
  const typing = states.some((state) => state.typing === true) ? first : 0;
  const counting = states.some((state) => state.counting === true) ? Math.min(first, COUNTING_SECONDS / COUNTING_SHARE) : 0;
  return Math.max(typing, counting);
}
