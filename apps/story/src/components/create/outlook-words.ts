import { ADVISED_SEGMENTS } from '@/lib/storyboard-estimate';
import type { CreateSceneRow } from './create-scenes';
import type { KeptStyle } from './kept-style';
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

/** 'Scene 2 stays in the style Business. Tick it too for one style and pace in the whole story.' */
function styleWarnings({ kept }: RunOutlook, base: OutlookBase | null): string[] {
  const styles = kept === 0 || base === null ? [] : base.keptStyles;
  return [...new Set(styles.map(({ words }) => words))].map((words) => {
    const numbers = styles.filter((one) => one.words === words).map(({ number }) => number);
    return `${capital(scenesNamed(numbers))} ${either(numbers.length, 'stays', 'stay')} in ${words}. Tick ${either(numbers.length, 'it', 'them')} too for one style and pace in the whole story.`;
  });
}

function warningsOf(outlook: RunOutlook, base: OutlookBase | null): string[] {
  const { approved, segments } = outlook;
  return [
    ...shapeWarnings(outlook, base),
    ...styleWarnings(outlook, base),
    ...(approved.length > 0 ? [`${capital(scenesNamed(approved))} ${either(approved.length, 'has', 'have')} approved key frames. They will be made again.`] : []),
    ...(segments > ADVISED_SEGMENTS ? ['This is a lot for one run. It is safer to tick fewer scenes and make the rest after them.'] : []),
  ];
}

/** What the run starts from, and what the Brief changes in it. */
export interface OutlookBase {
  /** How the version is called, such as `v2`. */
  id: string;
  /** It is an animated draft: its scenes have moves too, and the run makes such. */
  isDraft: boolean;
  /** The newest version. */
  newestId: string;
  /** Scenes the run keeps in another style or pace than that of the Brief. */
  keptStyles: readonly KeptStyle[];
  /** What of the look the kept scenes get too. */
  newLook: KeptLookChange;
}

function linesOf({ kept }: RunOutlook, base: OutlookBase | null): string[] {
  if (base === null) return [];
  const what = base.isDraft ? 'key frames, moves, notes and approvals' : 'key frames, notes and approvals';
  if (kept === 0) return [`This makes a whole new ${base.isDraft ? 'animated draft' : 'storyboard'}. Version ${base.id} stays as it is.`];
  return [
    ...(base.newestId === base.id ? [] : [`Starts from version ${base.id}, not from the newest one (${base.newestId}).`]),
    either(kept, `1 scene keeps its ${what}.`, `${kept} scenes keep their ${what}.`),
  ];
}

/** 'The kept scenes get the new colours too.'; nothing without a change. */
function newLookLines(kept: number, { colours, font }: KeptLookChange): string[] {
  const parts = [...(colours ? ['colours'] : []), ...(font ? ['font'] : [])];
  return kept === 0 || parts.length === 0 ? [] : [`The kept ${either(kept, 'scene gets', 'scenes get')} the new ${listed(parts)} too.`];
}

function detailsOf({ kept, keptOld, keptLayout, noted, removed }: RunOutlook, { id, isDraft, newLook }: OutlookBase): string[] {
  const gone = either(removed, '1 scene is no longer in the script. Its', `${removed} scenes are no longer in the script. Their`);
  return [
    ...(isDraft && kept > 0 ? ['Only the move into a kept scene that follows another scene than before is made again.'] : []),
    ...(keptOld.length > 0 ? [`${capital(scenesNamed(keptOld))} ${either(keptOld.length, 'keeps the words it was', 'keep the words they were')} made with.`] : []),
    ...(keptLayout.length > 0 ? [`${capital(scenesNamed(keptLayout))} ${either(keptLayout.length, 'keeps the layout it was', 'keep the layouts they were')} made with.`] : []),
    ...(noted.length > 0 ? [`The notes on ${scenesNamed(noted)} stay in version ${id} and are not sent.`] : []),
    ...(removed > 0 ? [`${gone} key frames stay in version ${id}.`] : []),
    ...newLookLines(kept, newLook),
  ];
}

/** Each line only with its reason, and none while nothing is ticked. `base` null: there is none, or it cannot be read. */
export function outlookLines(outlook: RunOutlook, base: OutlookBase | null): OutlookLines {
  if (outlook.sceneIds.length === 0) return { warnings: [], lines: [], details: [] };
  return { warnings: warningsOf(outlook, base), lines: linesOf(outlook, base), details: base === null ? [] : detailsOf(outlook, base) };
}

/** What stands under the button while nothing is ticked; null without scenes. */
export function nothingTickedLine(rows: readonly CreateSceneRow[]): string | null {
  if (rows.length === 0) return null;
  const isDone = rows.every((row) => canTick(row) && (row.status?.state === 'needs-review' || row.status?.state === 'approved'));
  return isDone ? 'Every scene has key frames that fit the script. Tick a scene to make it again.' : 'Tick at least one scene.';
}
