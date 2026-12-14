import { resolveTimeline, stateAt } from '../timeline';
import { DEMO_FRAME, SCHEMA_VERSION, type Project, type ProjectVoice, type Snapshot, type TimelineSegment, type Transition, type TransitionSegment } from '../types';
import { compileScript, type StoryScript } from '../verbs/script';
import type { SpokenWord } from '../voice/transcript';
import { lineWords } from '../voice/word-units';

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

/** The story with further speech segments for one beat: `s-<beat>-2`, `-3` and so on. Without `seconds` their length is estimated. */
export function withSegments(project: Project, beatId: string, texts: readonly string[], seconds?: number): Project {
  const more = texts.map((text, index) => ({ id: `s-${beatId}-${index + 2}`, text, ...(seconds === undefined ? {} : { durationSeconds: seconds }) }));
  const scenes = Object.entries(project.story.scenes).map(([id, scene]) => [
    id,
    { ...scene, beats: scene.beats.map((beat) => (beat.id === beatId ? { ...beat, moreSegmentIds: more.map((segment) => segment.id) } : beat)) },
  ]);
  return { ...project, speech: { segments: [...project.speech.segments, ...more] }, story: { ...project.story, scenes: Object.fromEntries(scenes) } };
}

/** A voice from beat ids and their starts. */
export function voiceOf(durationSeconds: number, starts: Record<string, number>): ProjectVoice {
  return { durationSeconds, beats: Object.entries(starts).map(([beatId, startSeconds]) => ({ beatId, startSeconds })) };
}

export const nameOf = (segment: TimelineSegment): string => (segment.kind === 'hold' ? segment.beatId : segment.transitionId);

// ---- Stories whose items are named in a line -------------------------------------


export type TestElement = StoryScript['elements'][number];
export type TestStep = StoryScript['scenes'][number]['steps'][number];

/** The four cards of the demo story *Payments first*, in story order. */
export const PAYMENT_CARDS: TestElement[] = [
  ['checkout', 'lucide:shopping-cart', 'Checkout'],
  ['refunds', 'lucide:undo-2', 'Refunds'],
  ['fraud', 'lucide:shield-alert', 'Fraud'],
  ['invoices', 'lucide:file-text', 'Invoices'],
].map(([id, icon, title]): TestElement => ({ id, content: { kind: 'card', variant: 'icon-top', icon, title } }));

export const HEADING: TestElement = { id: 'heading', tone: 'primary', content: { kind: 'text', text: 'Payments' } };
export const PAYMENTS = [HEADING, ...PAYMENT_CARDS];
const CARD_IDS = PAYMENT_CARDS.map(({ id }) => id);

/** The heading alone, then with the cards in a row below it, as in the demo. */
export const headingStep = (line = 'Payments come first this quarter.'): TestStep => ({ verb: 'place', picture: { title: { items: ['heading'] } }, lines: [line] });
export const rowStep = (line: string, items: readonly string[] = CARD_IDS): Extract<TestStep, { verb: 'place' }> => ({
  verb: 'place',
  pace: 'quick',
  reveal: 'together',
  picture: { title: { items: ['heading'] }, body: { layout: 'row', items: [...items] } },
  lines: [line],
});

/** A story of one scene. */
export function scriptStory(elements: readonly TestElement[], steps: readonly TestStep[]): Project {
  const script: StoryScript = { id: 'small', title: 'Small', elements: [...elements], scenes: [{ title: 'Only', steps: [...steps] }] };
  return compileScript(script);
}

/** The last move into each picture after the first, with the picture held before it. A still on the way without words is no picture of its own. */
export function movesInto(project: Project): { move: TransitionSegment; lastSnapshotId: string }[] {
  const { segments } = resolveTimeline(project);
  const interim = new Set(project.story.snapshots.filter(({ kind }) => kind === 'interim').map(({ id }) => id));
  const silent = new Set(project.speech.segments.filter(({ text }) => text.trim() === '').map(({ id }) => id));
  let held = '';
  return segments.flatMap((segment, index) => {
    if (segment.kind !== 'hold' || (interim.has(segment.snapshotId) && silent.has(segment.speechSegmentId))) return [];
    const move = segments[index - 1];
    const lastSnapshotId = held;
    held = segment.snapshotId;
    return move?.kind === 'transition' ? [{ move, lastSnapshotId }] : [];
  });
}

/** The beats of a story in playing order. */
export const beatIds = (project: Project): string[] => project.story.sceneIds.flatMap((id) => project.story.scenes[id].beats.map((beat) => beat.id));

/** Opacity of an element at a time. */
export const opacityAt = (project: Project, id: string, seconds: number): number => stateAt(project, seconds).elements.find(({ elementId }) => elementId === id)?.opacity ?? 0;

/** A line said from `startSeconds` on, with the same time for each word and no pause between them. */
export function spokenLine(text: string, startSeconds: number, secondsPerWord: number): SpokenWord[] {
  return lineWords(text).map((word, index) => ({ text: word, startSeconds: startSeconds + index * secondsPerWord, endSeconds: startSeconds + (index + 1) * secondsPerWord }));
}

/** The voice as it would be without items that wait for their words. */
export const withoutCues = (voice: ProjectVoice): ProjectVoice => ({ ...voice, beats: voice.beats.map(({ cues: _cues, ...beat }) => beat) });
