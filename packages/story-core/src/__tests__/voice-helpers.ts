import { DEMO_FRAME, SCHEMA_VERSION, type Project, type ProjectVoice, type Snapshot, type TimelineSegment, type Transition } from '../types';

/** One beat of a small test story. */
export interface TestBeat {
  id: string;
  /** Snapshot id. */
  shot: string;
  text?: string;
  /** Natural length of the hold. */
  seconds?: number;
  scene?: string;
  /** The snapshot is an in-between still. */
  isInterim?: boolean;
}

/** A dot that stands at another place in each snapshot. Moves between neighbours last 1 s unless `moves` says more. */
export function testStory(beats: readonly TestBeat[], moves: Record<string, Partial<Transition>> = {}): Project {
  const shots = [...new Set([...beats.map((beat) => beat.shot), ...Object.values(moves).flatMap((move) => (move.via ?? []).map((via) => via.snapshotId))])];
  const sceneIds = [...new Set(beats.map((beat) => beat.scene ?? 'main'))];
  const pairs = new Set(beats.slice(1).flatMap((beat, index) => (beat.shot === beats[index].shot ? [] : [`${beats[index].shot}>${beat.shot}`])));
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: beats.map((beat) => ({ id: `s-${beat.id}`, text: beat.text ?? '', durationSeconds: beat.seconds ?? 2 })) },
    story: {
      id: 'test',
      elements: [{ id: 'dot', content: { kind: 'shape', shape: 'circle' } }],
      snapshots: shots.map((id, index): Snapshot => ({
        id,
        title: id,
        ...(beats.some((beat) => beat.shot === id && beat.isInterim) ? { kind: 'interim' } : {}),
        states: { dot: { x: index * 100, y: 0, width: 10, height: 10, opacity: 1 } },
      })),
      transitions: [...pairs].map((pair): Transition => {
        const [fromSnapshotId, toSnapshotId] = pair.split('>');
        return { id: pair, fromSnapshotId, toSnapshotId, durationSeconds: 1, ...moves[pair] };
      }),
      sceneIds,
      scenes: Object.fromEntries(
        sceneIds.map((id) => [
          id,
          { id, beats: beats.filter((beat) => (beat.scene ?? 'main') === id).map((beat) => ({ id: beat.id, snapshotId: beat.shot, speechSegmentId: `s-${beat.id}` })) },
        ]),
      ),
    },
  };
}

export const withVoice = (project: Project, voice: ProjectVoice): Project => ({ ...project, voice });

/** A voice from beat ids and their starts. */
export function voiceOf(durationSeconds: number, starts: Record<string, number>): ProjectVoice {
  return { durationSeconds, beats: Object.entries(starts).map(([beatId, startSeconds]) => ({ beatId, startSeconds })) };
}

export const nameOf = (segment: TimelineSegment): string => (segment.kind === 'hold' ? segment.beatId : segment.transitionId);
