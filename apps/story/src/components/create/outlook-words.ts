import { ADVISED_SEGMENTS } from '@/lib/storyboard-estimate';
import type { CreateSceneRow } from './create-scenes';
import type { KeptLookChange } from './new-look';
import { listed } from './reach-words';
import { canTick, type RunOutlook } from './scene-ticks';

/** What the panel of *Create* says about a run before it starts. Pure. */

export interface OutlookLines {
  /** What the author may not want. */
  warnings: string[];
  /** What becomes of the storyboard there is. */
  lines: string[];
  details: string[];
}

/** The words for one and for several. */
const either = (count: number, one: string, several: string): string => (count === 1 ? one : several);

/** 'scene 2', 'scenes 1 and 3'. */
const scenesNamed = (numbers: readonly number[]): string => `${either(numbers.length, 'scene', 'scenes')} ${listed(numbers.map(String))}`;
const capital = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** Key frames cannot change their shape: why the run keeps none, and which scenes stay without. */
function shapeWarnings({ shape, notMade }: RunOutlook, base: OutlookBase | null): string[] {
  if (shape === null || base === null) return [];
  return [
    `The story is ${shape.to} now, and the key frames of ${base.id} are ${shape.from}. Key frames cannot change their shape, so all scenes have to be made again.`,
    ...(notMade.length > 0 ? [`${capital(scenesNamed(notMade))} ${either(notMade.length, 'is not ticked: it has', 'are not ticked: they have')} no key frames in ${shape.to} until you make ${either(notMade.length, 'it', 'them')}.`] : []),
  ];
}

/** A draft's pictures are never kept as key frames: which scenes stay without. Said also when the draft could not be read. */
function draftWarnings({ draft, shape, notMade }: RunOutlook): string[] {
  if (draft === null || shape !== null || notMade.length === 0) return [];
  const without = `${capital(scenesNamed(notMade))} ${either(notMade.length, 'is not ticked and has', 'are not ticked and have')} no key frames in the new storyboard until you make ${either(notMade.length, 'it', 'them')}.`;
  return [`Version ${draft.id} is an animated draft, and a run for single scenes cannot keep the rest of it. ${without}`];
}

/** The storyboard from which a run would need fewer scenes. */
function keepsInsteadLines({ draft }: RunOutlook): string[] {
  return draft === null || draft.keepsInstead === null ? [] : [`To keep the key frames of ${draft.keepsInstead} instead, show that version in Review first.`];
}

function warningsOf(outlook: RunOutlook, base: OutlookBase | null): string[] {
  const { approved, segments } = outlook;
  return [
    ...shapeWarnings(outlook, base),
    ...draftWarnings(outlook),
    ...(approved.length > 0 ? [`${capital(scenesNamed(approved))} ${either(approved.length, 'has', 'have')} approved key frames. They will be made again.`] : []),
    ...(segments > ADVISED_SEGMENTS ? ['This is a lot for one run. It is safer to tick fewer scenes and make the rest after them.'] : []),
  ];
}

/** What the run starts from, and what the Brief changes in it. */
export interface OutlookBase {
  id: string;
  /** The newest version. */
  newestId: string;
  isStyleOrPaceNew: boolean;
  /** What of the look the kept scenes get too. */
  newLook: KeptLookChange;
}

function linesOf({ kept }: RunOutlook, base: OutlookBase | null): string[] {
  if (base === null) return [];
  if (kept === 0) return [`This makes a whole new storyboard. Version ${base.id} stays as it is.`];
  return [
    ...(base.newestId === base.id ? [] : [`Starts from version ${base.id}, not from the newest one (${base.newestId}).`]),
    either(kept, '1 scene keeps its key frames, notes and approvals.', `${kept} scenes keep their key frames, notes and approvals.`),
  ];
}

/** 'The kept scenes get the new colours too.'; nothing without a change. */
function newLookLines(kept: number, { colours, font }: KeptLookChange): string[] {
  const parts = [...(colours ? ['colours'] : []), ...(font ? ['font'] : [])];
  return kept === 0 || parts.length === 0 ? [] : [`The kept ${either(kept, 'scene gets', 'scenes get')} the new ${listed(parts)} too.`];
}

function detailsOf({ kept, keptOld, keptLayout, noted, removed }: RunOutlook, { id, isStyleOrPaceNew, newLook }: OutlookBase): string[] {
  const gone = either(removed, '1 scene is no longer in the script. Its', `${removed} scenes are no longer in the script. Their`);
  return [
    ...(keptOld.length > 0 ? [`${capital(scenesNamed(keptOld))} ${either(keptOld.length, 'keeps the words it was', 'keep the words they were')} made with.`] : []),
    ...(keptLayout.length > 0 ? [`${capital(scenesNamed(keptLayout))} ${either(keptLayout.length, 'keeps the layout it was', 'keep the layouts they were')} made with.`] : []),
    ...(noted.length > 0 ? [`The notes on ${scenesNamed(noted)} stay in version ${id} and are not sent.`] : []),
    ...(removed > 0 ? [`${gone} key frames stay in version ${id}.`] : []),
    ...(isStyleOrPaceNew && kept > 0 ? ['Style or pace changed. Only the ticked scenes get it.'] : []),
    ...newLookLines(kept, newLook),
  ];
}

/** Each line only with its reason, and none while nothing is ticked. `base` null: there is none, or it cannot be read. */
export function outlookLines(outlook: RunOutlook, base: OutlookBase | null): OutlookLines {
  if (outlook.sceneIds.length === 0) return { warnings: [], lines: [], details: [] };
  return { warnings: warningsOf(outlook, base), lines: [...linesOf(outlook, base), ...keepsInsteadLines(outlook)], details: base === null ? [] : detailsOf(outlook, base) };
}

/** What stands under the button while nothing is ticked; null without scenes. */
export function nothingTickedLine(rows: readonly CreateSceneRow[]): string | null {
  if (rows.length === 0) return null;
  const isDone = rows.every((row) => canTick(row) && (row.status?.state === 'needs-review' || row.status?.state === 'approved'));
  return isDone ? 'Every scene has key frames that fit the script. Tick a scene to make it again.' : 'Tick at least one scene.';
}
