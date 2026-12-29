import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { OutsideVersion } from './use-studio-versions';

/** All words of the bars about changes from outside the page. Pure. */

/** After the sentence of `conflictWords`. */
export const CONFLICT_ADVICE = 'Your changes are not saved yet. To keep your text, copy it before you reload.';
export const RELOAD = 'Reload';
export const VERSION_WORDS: Record<OutsideVersion, string> = {
  new: 'A new version was made outside this page.',
  other: 'Another version was made the current one outside this page.',
};
export const SHOW_VERSION = 'Show it';

const COLOURS = 'settings.themeId';
/** Of parts there is one of. */
const SINGLE_PARTS: Readonly<Record<string, string>> = {
  name: 'the name',
  'settings.goal': 'the goal',
  'settings.style': 'the style',
  'settings.pace': 'the pace',
  'settings.font': 'the font',
  'settings.model': 'the model',
  'settings.format': 'the format',
  // Both sides moved scenes, or together they have too many.
  scenes: 'the list of scenes',
};

/** `many`: how several parts with the same words are called; absent: there are never several. `isPlural`: `one` is a plural word. */
interface PartName {
  one: string;
  many?: string;
  isPlural?: true;
}

function nameOf(part: string, scenes: readonly StoryboardScene[]): PartName {
  // A part without an id has no kind either.
  const kind = part.slice(0, Math.max(0, part.indexOf(':')));
  const id = part.slice(kind.length + 1);
  if (kind === 'scene') {
    const index = scenes.findIndex((scene) => scene.id === id);
    return index < 0 ? { one: 'a scene', many: 'scenes' } : { one: `Scene ${index + 1}` };
  }
  if (kind === 'note') return { one: 'a note', many: 'notes' };
  if (kind === 'approval') return { one: 'an approval', many: 'approvals' };
  if (kind === 'texts') return { one: `the texts of ${id}`, isPlural: true };
  if (part === COLOURS) return { one: 'the colours', isPlural: true };
  return { one: (Object.hasOwn(SINGLE_PARTS, part) ? SINGLE_PARTS[part] : undefined) ?? 'the storyboard' };
}

const listed = (words: readonly string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

/** What was changed on both sides, by the keys of `storyboard-merge.ts`: "Scene 2 was also changed outside this page." `scenes`: those on the page. */
export function conflictWords(parts: readonly string[], scenes: readonly StoryboardScene[]): string {
  const counts = new Map<string, { name: PartName; count: number }>();
  for (const part of parts) {
    const name = nameOf(part, scenes);
    counts.set(name.one, { name, count: (counts.get(name.one)?.count ?? 0) + 1 });
  }
  const names = [...counts.values()].map(({ name: { one, many }, count }) => (count > 1 && many !== undefined ? `${count} ${many}` : one));
  // All of them, however many: *Reload* gives up every part of the list.
  const words = listed(names);
  const [first] = counts.values();
  const isOne = parts.length === 1 && first?.name.isPlural !== true;
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} ${isOne ? 'was' : 'were'} also changed outside this page.`;
}
