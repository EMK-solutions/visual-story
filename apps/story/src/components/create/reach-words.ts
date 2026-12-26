import type { FramePart } from '@visual-flow/story-core';
import type { NoteReach } from '@/lib/storyboard-notes';
import { sceneNoteLabel } from './create-outcome';
import type { Selection } from './selection';
import type { FrameView, SceneView, StoryboardView } from './storyboard-view';

/** How far a note reaches and what it is on, in words for the author. Pure. */

/** From this many frames in a row on, they are named as a range. */
const RANGE_FROM = 3;

/** 'a', 'a and b', 'a, b and c'. */
export function listed(words: readonly string[]): string {
  return words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

/** The labels of the frames that are in `ids`, in runs of neighbours. */
function runsOf({ frames }: SceneView, ids: ReadonlySet<string>): string[][] {
  return frames.reduce<string[][]>((runs, { snapshotId, label }, index) => {
    if (!ids.has(snapshotId)) return runs;
    const before = frames[index - 1];
    const isNext = before !== undefined && ids.has(before.snapshotId);
    return isNext ? [...runs.slice(0, -1), [...(runs.at(-1) ?? []), label]] : [...runs, [label]];
  }, []);
}

/** '1.2 to 1.6', '1.1 and 1.3', '1.2 to 1.6 and 2.1': three or more in a row within a scene as a range; ids in story order. */
export function frameRanges(view: StoryboardView, ids: readonly string[]): string {
  const wanted = new Set(ids);
  const runs = view.scenes.flatMap((scene) => runsOf(scene, wanted));
  return listed(runs.flatMap((run) => (run.length < RANGE_FROM ? run : [`${run[0]} to ${run.at(-1)}`])));
}

function framesReached({ scenes }: StoryboardView, reach: NoteReach): string[] {
  if (reach.scope === 'frame') return [reach.target];
  const reached = reach.scope === 'story' ? scenes : scenes.filter(({ sceneId }) => sceneId === reach.target);
  return reached.flatMap(({ frames }) => frames.map(({ snapshotId }) => snapshotId));
}

/** The line under *Applies to*: the frames that may change and the approved ones that stay. `isIdle`: no frame may change. */
export function reachLine(view: StoryboardView, reach: NoteReach, isApproved: (frameId: string) => boolean): { text: string; isIdle: boolean } {
  const reached = framesReached(view, reach);
  const approved = reached.filter(isApproved);
  const free = reached.filter((id) => !isApproved(id));
  const [are, stay] = approved.length === 1 ? ['is', 'stays'] : ['are', 'stay'];
  if (free.length === 0) return { text: `No frame may change: ${frameRanges(view, approved)} ${are} approved.`, isIdle: true };
  if (reach.scope === 'frame') return { text: `Only frame ${frameRanges(view, free)} may change.`, isIdle: false };
  const change = `May change ${free.length === 1 ? 'frame' : 'frames'} ${frameRanges(view, free)}.`;
  return { text: approved.length === 0 ? change : `${change} ${frameRanges(view, approved)} ${are} approved and ${stay}.`, isIdle: false };
}

/** The name of the note field: 'Note on frame 1.2', 'Note on Role brief, frame 1.2', 'Note on scene 1 · …', 'Note on the story'. */
export function noteLabel({ target }: Selection, path: readonly FramePart[], scene: SceneView, frame: FrameView): string {
  if (target.kind === 'story') return 'Note on the story';
  if (target.kind === 'scene') return sceneNoteLabel(scene.number, scene.title);
  const part = path.at(-1);
  return part === undefined ? `Note on frame ${frame.label}` : `Note on ${part.name}, frame ${frame.label}`;
}
