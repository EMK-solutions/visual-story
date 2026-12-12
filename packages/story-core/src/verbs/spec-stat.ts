import type { SpecItem } from '../storyboard-spec';
import type { Fitted } from './spec-fit';
import { measureStat, type StatContent } from './stat-size';
import { parseStat } from './stat-value';
import type { SpecialContent } from './spec-special';

/**
 * A label that is a number, large, with its caption below (`look: stat`). The label is the
 * number as it is written (`$4.2M`, `37%`), the caption says what it counts. It takes the box
 * it is given and its type follows the box, so a row of them has one size of number.
 */
export const STAT: SpecialContent = {
  kind: 'stat',
  name: 'a stat',
  handles: (uses) => uses.some(({ look }) => look === 'stat'),
  // A number mixes with no other look while it is on screen.
  conflicts: (uses) => uses.some(({ look }) => look !== 'stat'),
  // The shape follows from the words, its own and those of the numbers beside it (`statShape`): it is the same in every picture, and scales with the cell.
  fit: () => ({}),
  shared: statShape,
  elements: ({ id, item, parentId, fit }) => {
    const content = statContent(item);
    const shared = { ...(item.tone ? { tone: item.tone } : {}), ...(parentId ? { parentId } : {}) };
    // The checker says a stat needs a number; the text keeps what the model wrote readable until then.
    if (!content) return [{ id, content: { kind: 'text', text: item.label }, ...shared }];
    return [{ id, content: { ...content, ...(fit.width !== undefined ? { width: fit.width } : {}), ...(fit.captionLines ? { labelLines: fit.captionLines } : {}) }, ...shared }];
  },
  drawnAs: () => 'stat',
};

/**
 * The card of a number: as wide as the widest of those beside it, and with room for two
 * lines when a caption on one would keep them all smaller than their natural size.
 */
function statShape(items: readonly SpecItem[], room = Infinity): Fitted {
  const contents = items.flatMap((item) => statContent(item) ?? []);
  if (contents.length === 0) return {};
  const widest = (lines: Pick<StatContent, 'labelLines'>): number => Math.max(...contents.map((content) => measureStat({ ...content, ...lines }).size.width));
  const isWrapped = widest({}) > room && widest({ labelLines: 2 }) < widest({});
  const lines = isWrapped ? { labelLines: 2 as const } : {};
  return { ...(contents.length > 1 ? { width: widest(lines) } : {}), ...(isWrapped ? { captionLines: 2 as const } : {}) };
}

/** The number of an item and its caption. Undefined for a label without a number. */
export function statContent({ label, caption = '' }: SpecItem): StatContent | undefined {
  const parsed = parseStat(label);
  if (!parsed) return undefined;
  const { value, prefix, suffix, decimals } = parsed;
  return { kind: 'stat', value, label: caption, sizedBy: 'box', ...(prefix ? { prefix } : {}), ...(suffix ? { suffix } : {}), ...(decimals ? { decimals } : {}) };
}
