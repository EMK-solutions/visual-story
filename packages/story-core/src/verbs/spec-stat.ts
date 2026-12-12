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
  // The shape follows from the words: type, width and height are the same in every picture, and scale with the cell.
  fit: () => ({}),
  elements: ({ id, item, parentId }) => {
    const parsed = parseStat(item.label);
    const shared = { ...(item.tone ? { tone: item.tone } : {}), ...(parentId ? { parentId } : {}) };
    // The checker says a stat needs a number; the text keeps what the model wrote readable until then.
    if (!parsed) return [{ id, content: { kind: 'text', text: item.label }, ...shared }];
    const { value, prefix, suffix, decimals } = parsed;
    return [{ id, content: { kind: 'stat', value, label: item.caption ?? '', sizedBy: 'box', ...(prefix ? { prefix } : {}), ...(suffix ? { suffix } : {}), ...(decimals ? { decimals } : {}) }, ...shared }];
  },
  drawnAs: () => 'stat',
};
