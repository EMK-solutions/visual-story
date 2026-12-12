import { hasBody } from '../layouts/via-picture';
import { everyItem, type SpecItem, type SpecKeySnapshot } from '../storyboard-spec';

/**
 * `others: dim` on elements that are all on screen shows the picture before it again,
 * with what it does not list dimmed. With something new it is a picture of its own, and
 * the engine dims what stays beside it.
 */

/** What the spotlight falls on. */
export interface SpotlightBefore {
  /** The picture before it as the cast read it, so a spotlight itself when that was one. With `via: back`: the one the camera comes back to. Undefined for the first. */
  snapshot: SpecKeySnapshot | undefined;
  /** An element with this label is on screen, by itself or in a box. Upper and lower case count as the same. */
  isOnScreen(label: string): boolean;
}

/**
 * The key snapshot to read in place of the written one, or undefined when that stands
 * for itself. The cast compares the two: body items and `main` of the picture that the
 * written one does not list are its `dimmed`, and it keeps the written one as `written`.
 *
 * `- items: Growth · others: dim` after a row of Hiring, Growth and Pay → that row, with
 * the `say`, `name` and `others` of this one, and without the `via` it had: the camera
 * moves by what the returned key snapshot says. `bigger` stays as that picture has it, unless this one names another.
 */
export function spotlightOf(written: SpecKeySnapshot, { snapshot, isOnScreen }: SpotlightBefore): SpecKeySnapshot | undefined {
  const listed = everyItem(written);
  const isInPlace = written.via === undefined || (written.via.move === 'back' && hasBody(written));
  if (!snapshot || written.others !== 'dim' || !isInPlace || listed.length === 0 || !listed.every(({ label }) => isOnScreen(label))) return undefined;
  const { name: _name, via: _via, reveal: _reveal, others: _others, say: _say, ...shown } = snapshot;
  const { name, via, bigger, reveal, say } = written;
  return {
    ...withMarks(shown, listed),
    ...(name !== undefined ? { name } : {}),
    ...(via ? { via } : {}),
    ...(bigger !== undefined ? { bigger } : {}),
    ...(reveal ? { reveal } : {}),
    others: 'dim',
    say,
  };
}

/** The picture the next spotlight repeats: this one, with the `bigger` of the picture before it. One that a spotlight names holds for that spotlight alone. */
export function afterSpotlight({ bigger: _bigger, ...shown }: SpecKeySnapshot, { bigger }: SpecKeySnapshot): SpecKeySnapshot {
  return { ...shown, ...(bigger !== undefined ? { bigger } : {}) };
}

/** An element on screen, with its caption. */
export interface Captioned {
  label: string;
  caption?: string;
}

/**
 * A spotlight that names elements by their captions, with their labels instead: `Footfall`
 * of the number `48K — Footfall`. A caption that several have names none, and is refused.
 */
export function namedByLabel(written: SpecKeySnapshot, screen: readonly Captioned[]): { snapshot: SpecKeySnapshot; issues: string[] } {
  if (written.others !== 'dim') return { snapshot: written, issues: [] };
  const ownersOf = (label: string): readonly Captioned[] =>
    screen.some((each) => isSame(each.label, label)) ? [] : screen.filter(({ caption }) => caption !== undefined && isSame(caption, label));
  const labelOf = (label: string): string => {
    const [owner, ...others] = ownersOf(label);
    return owner && others.length === 0 ? owner.label : label;
  };
  const named = (item: SpecItem): SpecItem => ({ ...item, label: labelOf(item.label) });
  const { main, bigger, items, columns, rows } = written;
  const issues = [...new Set([...items, ...(main ? [main] : [])].map(({ label }) => label))].flatMap((label) => {
    const owners = ownersOf(label);
    return owners.length > 1 ? [`"${label}" is the caption of ${owners.map((owner) => `"${owner.label}"`).join(' and ')}; list the one that stays bright by its label`] : [];
  });
  return {
    snapshot: {
      ...written,
      ...(main ? { main: named(main) } : {}),
      ...(bigger !== undefined ? { bigger: labelOf(bigger) } : {}),
      items: items.map(named),
      ...(columns ? { columns: columns.map((column) => column.map(named)) } : {}),
      ...(rows ? { rows: rows.map((row) => row.map(named)) } : {}),
    },
    issues,
  };
}

const isSame = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The picture with the icon, tone, caption and status that the listed items give: `Pro (done)` in a spotlight has its mark. */
function withMarks(shown: Omit<SpecKeySnapshot, 'say'>, listed: readonly SpecItem[]): Omit<SpecKeySnapshot, 'say'> {
  const marked = (item: SpecItem): SpecItem => {
    const { label: _label, subItems: _held, ...marks } = listed.find(({ label }) => isSame(label, item.label)) ?? item;
    return { ...item, ...marks, ...(item.subItems ? { subItems: item.subItems.map(marked) } : {}) };
  };
  const { title, main, items, columns, rows } = shown;
  return {
    ...shown,
    ...(title ? { title: title.map(marked) } : {}),
    ...(main ? { main: marked(main) } : {}),
    items: items.map(marked),
    ...(columns ? { columns: columns.map((column) => column.map(marked)) } : {}),
    ...(rows ? { rows: rows.map((row) => row.map(marked)) } : {}),
  };
}
