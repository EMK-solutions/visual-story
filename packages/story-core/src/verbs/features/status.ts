import { bodyItems, everyItem, type SpecStatus } from '../../storyboard-spec';
import { STATUS_LOOK } from '../cards';
import type { ToneRole } from '../../types';
import type { CastPicture } from '../spec-cast';
import { boxIssues } from './marks';
import type { SpecFeature } from './types';

/** The word on the chip of a status. */
export const STATUS_WORDS: Readonly<Record<SpecStatus, string>> = {
  done: 'Done',
  'in-progress': 'In progress',
  todo: 'To do',
  blocked: 'Blocked',
};

/** The tones of the chips: what is under way is no warning. A card with a `status` of its own keeps `STATUS_LOOK`. */
const CHIP_TONES: Readonly<Partial<Record<SpecStatus, ToneRole>>> = { 'in-progress': 'primary' };

/** Icon and tone of the chip. An item that warns has a flag in its own tone: the chip then says so too. */
export function statusChip(status: SpecStatus, itemTone?: ToneRole): { text: string; icon: string; tone: ToneRole } {
  const warning = itemTone === 'warning' || itemTone === 'negative' ? itemTone : undefined;
  return { text: STATUS_WORDS[status], icon: warning ? 'lucide:flag' : STATUS_LOOK[status].icon, tone: warning ?? CHIP_TONES[status] ?? STATUS_LOOK[status].tone };
}

/** A number has no place for a chip. */
function statIssues({ snapshot, main, items }: CastPicture): string[] {
  const body = bodyItems(snapshot);
  const stats = [...(main && snapshot.main?.status ? [main] : []), ...items.filter((_, index) => body[index]?.status !== undefined)].filter(({ drawn }) => drawn === 'stat');
  return [...new Set(stats.map(({ item }) => item.label))].map((label) => `"${label}" is a stat and can't have a status; leave it out, or say it in the caption`);
}

/** How far an item is: a chip with a word, and with a flag when its tone warns. */
export const STATUS: SpecFeature = {
  name: 'status',
  isUsed: (snapshot) => everyItem(snapshot).some(({ status }) => status !== undefined),
  issues: (picture, _before, all) => [...boxIssues(picture, 'status', all), ...statIssues(picture)],
};
