import { ADVISED_SEGMENTS } from '@/lib/storyboard-estimate';
import type { CreateSceneRow } from './create-scenes';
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

function warningsOf({ approved, segments }: RunOutlook): string[] {
  return [
    ...(approved.length > 0 ? [`${capital(scenesNamed(approved))} ${either(approved.length, 'has', 'have')} approved key frames. They will be made again.`] : []),
    ...(segments > ADVISED_SEGMENTS ? ['This is a lot for one run. It is safer to tick fewer scenes and make the rest after them.'] : []),
  ];
}

function linesOf({ kept }: RunOutlook, baseId: string | null): string[] {
  if (kept > 0) return [either(kept, '1 scene keeps its key frames, notes and approvals.', `${kept} scenes keep their key frames, notes and approvals.`)];
  return baseId === null ? [] : [`This makes a whole new storyboard. Version ${baseId} stays as it is.`];
}

function detailsOf({ kept, keptOld, noted, removed }: RunOutlook, baseId: string, isStyleNew: boolean): string[] {
  const gone = either(removed, '1 scene is no longer in the script. Its', `${removed} scenes are no longer in the script. Their`);
  return [
    ...(keptOld.length > 0 ? [`${capital(scenesNamed(keptOld))} ${either(keptOld.length, 'keeps the words it was', 'keep the words they were')} made with.`] : []),
    ...(noted.length > 0 ? [`The notes on ${scenesNamed(noted)} stay in version ${baseId} and are not sent.`] : []),
    ...(removed > 0 ? [`${gone} key frames stay in version ${baseId}.`] : []),
    ...(isStyleNew && kept > 0 ? ['Style or pace changed. Only the ticked scenes get it.'] : []),
  ];
}

/** Each line only with its reason, and none while nothing is ticked. `baseId`: the storyboard the run starts from; null: there is none, or it cannot be read. */
export function outlookLines(outlook: RunOutlook, baseId: string | null, isStyleNew: boolean): OutlookLines {
  if (outlook.sceneIds.length === 0) return { warnings: [], lines: [], details: [] };
  return { warnings: warningsOf(outlook), lines: linesOf(outlook, baseId), details: baseId === null ? [] : detailsOf(outlook, baseId, isStyleNew) };
}

/** What stands under the button while nothing is ticked; null without scenes. */
export function nothingTickedLine(rows: readonly CreateSceneRow[]): string | null {
  if (rows.length === 0) return null;
  const isDone = rows.every((row) => canTick(row) && (row.status?.state === 'needs-review' || row.status?.state === 'approved'));
  return isDone ? 'Every scene has key frames that fit the script. Tick a scene to make it again.' : 'Tick at least one scene.';
}
