/**
 * When single items of a picture arrive: on their word, when one line names two
 * or more new items of the same kind. Otherwise everything arrives with the line.
 */
import { isStrokeContent } from '../kinds';
import { resolveTimeline } from '../timeline';
import type { Element, Project, ProjectVoice, TransitionSegment, VoiceCue, VoiceWord } from '../types';
import { arrivingItems, lineage, shownIn } from './arrivals';
import { namedItems } from './item-names';
import { ARRIVAL_SECONDS, CUE_REST_SECONDS, LEAD_SECONDS, LINE_DRAW_SECONDS, NAME_STEP_SECONDS, SHORTEST_ARRIVAL_SECONDS, UNNAMED_STEP_SECONDS } from './pacing';
import { lastMove, voiceBlocks } from './retime';

/** Beat id → its cues. `voice` has no cues yet. */
export function matchedCues(project: Project, voice: ProjectVoice): Map<string, VoiceCue[]> {
  const texts = new Map(project.speech.segments.map((segment) => [segment.id, segment.text]));
  const wordsOf = new Map(voice.beats.map(({ beatId, words = [] }) => [beatId, words]));
  const blocks = voiceBlocks(resolveTimeline({ ...project, voice }).segments, voice);
  const cues = new Map<string, VoiceCue[]>();
  blocks.forEach((block, index) => {
    const words = wordsOf.get(block.hold.beatId) ?? [];
    const before = blocks[index - 1];
    const move = lastMove(block);
    if (words.length === 0 || !before || !move) return;
    const items = arrivingItems(project, move, before.hold.snapshotId);
    const names = namedItems(project.story.elements, items, texts.get(block.hold.speechSegmentId) ?? '', words);
    const waiting = inArrivalOrder(waitingItems(items, names), move);
    if (waiting.length === 0) return;
    const endSeconds = blocks[index + 1]?.startSeconds ?? voice.durationSeconds;
    cues.set(block.hold.beatId, cuesOf({ project, move, waiting, names, words, endSeconds }));
  });
  return cues;
}

/** All items of each kind of which two or more are named, at different times. */
function waitingItems(items: readonly Element[], names: ReadonlyMap<string, number>): Element[] {
  return items.filter(({ content }) => {
    const times = items.filter((item) => item.content.kind === content.kind).flatMap((item) => names.get(item.id) ?? []);
    return new Set(times).size >= 2;
  });
}

const windowStart = (move: TransitionSegment, id: string): number => move.timing?.[id]?.start ?? 0;

/** As they arrive without cues: by window, then in story order. */
const inArrivalOrder = (items: readonly Element[], move: TransitionSegment): Element[] => [...items].sort((a, b) => windowStart(move, a.id) - windowStart(move, b.id));

interface WaitingBeat {
  project: Project;
  move: TransitionSegment;
  /** In arrival order. */
  waiting: readonly Element[];
  names: ReadonlyMap<string, number>;
  words: readonly VoiceWord[];
  endSeconds: number;
}

type Span = Omit<VoiceCue, 'elementId'>;

function cuesOf(beat: WaitingBeat): VoiceCue[] {
  const { move, waiting, names, words } = beat;
  // Until then the old picture is still leaving.
  const free = move.startSeconds + windowStart(move, waiting[0].id) * move.durationSeconds;
  const limit = limitOf(beat);
  const arriving = (from: number): Span => {
    const latest = Math.max(free, from);
    const end = Math.min(latest + ARRIVAL_SECONDS, limit);
    const startSeconds = end - latest < SHORTEST_ARRIVAL_SECONDS ? Math.max(free, end - SHORTEST_ARRIVAL_SECONDS) : latest;
    return { startSeconds, endSeconds: Math.max(startSeconds, end) };
  };

  const spans = new Map<string, Span>();
  let last: Span | null = null;
  const nameOf = ({ id }: Element): number => names.get(id) ?? Infinity;
  for (const item of waiting.filter(({ id }) => names.has(id)).sort((a, b) => nameOf(a) - nameOf(b))) {
    if (last) last = arriving(Math.max(nameOf(item) - LEAD_SECONDS, last.startSeconds + NAME_STEP_SECONDS));
    else last = arriving(isStageEmptyWithout(beat) ? free : nameOf(item) - LEAD_SECONDS);
    spans.set(item.id, last);
  }
  const heardUntil = words[words.length - 1].endSeconds;
  const atTheEnd = arriving(Math.max(heardUntil - ARRIVAL_SECONDS, (last?.startSeconds ?? free) + UNNAMED_STEP_SECONDS));
  return waiting.map(({ id }, index) => {
    const next = waiting.slice(index).find((item) => names.has(item.id));
    return { elementId: id, ...((next && spans.get(next.id)) ?? atTheEnd) };
  });
}

/** The latest end of an arrival: the picture rests before the next beat, after its lines are drawn. */
function limitOf({ project, waiting, endSeconds }: WaitingBeat): number {
  const { elements } = project.story;
  const ids = new Set(waiting.map(({ id }) => id));
  const byId = new Map(elements.map((element) => [element.id, element]));
  const isWaiting = (id: string): boolean => lineage(byId, id).some((each) => ids.has(each));
  const hasLines = elements.some(({ content }) => content.kind === 'connector' && (isWaiting(content.fromId) || isWaiting(content.toId)));
  return endSeconds - CUE_REST_SECONDS - (hasLines ? LINE_DRAW_SECONDS : 0);
}

/** Nothing but the waiting items shows in the picture, so without the first of them the stage would be empty. */
function isStageEmptyWithout({ project, move, waiting }: WaitingBeat): boolean {
  const snapshot = project.story.snapshots.find(({ id }) => id === move.toSnapshotId);
  if (!snapshot) return false;
  const ids = new Set(waiting.map(({ id }) => id));
  const byId = new Map(project.story.elements.map((element) => [element.id, element]));
  return [...shownIn(project, snapshot)].every((id) => {
    const element = byId.get(id);
    return (element && isStrokeContent(element.content)) || lineage(byId, id).some((each) => ids.has(each));
  });
}
