/**
 * When single items of a picture arrive: on their word, when one line names two
 * or more new items of the same kind. Otherwise everything arrives with the line.
 * Of a beat with several speech segments only the first one counts: the picture stays during the others.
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
    const line = texts.get(block.hold.speechSegmentId) ?? '';
    // Each kind for itself: an icon and the text below it can have the same name.
    const kinds = [...new Set(items.map(({ content }) => content.kind))].map((kind) => items.filter(({ content }) => content.kind === kind));
    const names = new Map(kinds.flatMap((alike) => [...namedItems(project.story.elements, alike, line, words)]));
    const waits = new Set(kinds.flatMap((alike) => waitingItems(inArrivalOrder(alike, move), names)));
    const waiting = inArrivalOrder(items.filter((item) => waits.has(item)), move);
    if (waiting.length === 0) return;
    const endSeconds = block.hold.moreStartSeconds?.[0] ?? blocks[index + 1]?.startSeconds ?? voice.durationSeconds;
    cues.set(block.hold.beatId, cuesOf({ project, move, waiting, names, words, endSeconds }));
  });
  return cues;
}

/**
 * Which items of one kind, in arrival order, wait: all of them when two or more
 * are named, at different times. Only texts that arrive before the first named
 * one do not: that is the title, and it comes with the line.
 */
function waitingItems(alike: readonly Element[], names: ReadonlyMap<string, number>): readonly Element[] {
  const times = alike.flatMap(({ id }) => names.get(id) ?? []);
  if (new Set(times).size < 2) return [];
  return alike[0].content.kind === 'text' ? alike.slice(alike.findIndex(({ id }) => names.has(id))) : alike;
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
  /** End of the first speech segment. */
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
  let lastName = -Infinity;
  const nameOf = ({ id }: Element): number => names.get(id) ?? Infinity;
  for (const item of waiting.filter(({ id }) => names.has(id)).sort((a, b) => nameOf(a) - nameOf(b))) {
    if (!last) last = arriving(isStageEmptyWithout(beat) ? free : nameOf(item) - LEAD_SECONDS);
    // Two kinds of items can have one name, such as an icon and its label: they come together.
    else if (nameOf(item) !== lastName) last = arriving(Math.max(nameOf(item) - LEAD_SECONDS, last.startSeconds + NAME_STEP_SECONDS));
    lastName = nameOf(item);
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
