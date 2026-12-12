import { everyItem, parseStoryboardSpec, specLabel, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import type { GenerateSpecResult } from './generate-spec';

/** A line this short may be a label spoken on purpose. */
const SHORT_LINE_WORDS = 3;

const plain = (line: string): string => line.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!?,;:…]+$/, '');
const isSentence = (line: string): boolean => plain(line).split(' ').length > SHORT_LINE_WORDS;

/** The draft of a reply, also of one that does not compile. */
export function draftedSpec({ spec, text }: Pick<GenerateSpecResult, 'spec' | 'text'>): StoryboardSpec | undefined {
  if (spec || !text) return spec;
  const parsed = parseStoryboardSpec(text);
  return parsed.ok ? parsed.spec : undefined;
}

/**
 * Key snapshots where the sentence about an element that was there before gave way to its bare
 * label, as happens when a note about places makes the model lay the picture out anew. A person
 * may ask for that, so it is told once and the same answer again stands.
 */
export function bareLabelIssues(before: StoryboardSpec, after: StoryboardSpec): string[] {
  return before.scenes.flatMap((scene, sceneIndex) =>
    scene.snapshots.flatMap((old, index) => {
      const revised = revisedSnapshot(old, index, after.scenes[sceneIndex]?.snapshots ?? []);
      if (!revised) return [];
      const [was, now] = [old.say.map(plain), revised.say.map(plain)];
      const labels = everyItem(old).map(({ label }) => plain(label));
      const lost = old.say.filter((line) => isSentence(line) && !labels.includes(plain(line)) && !now.includes(plain(line)));
      const bare = revised.say.filter((line) => labels.includes(plain(line)) && !was.includes(plain(line)));
      if (lost.length === 0 || bare.length === 0) return [];
      const quoted = (lines: readonly string[]): string => lines.map((line) => `"${line}"`).join(', ');
      return [`${specLabel(sceneIndex, index)}: ${quoted(bare)} ${bare.length === 1 ? 'is only a label as a say line' : 'are only labels as say lines'}; keep the sentences there were, word for word: ${quoted(lost)}. If the note cannot be done with them, leave the key snapshot as it was and list the note in notApplied`];
    }),
  );
}

/** The key snapshot of the same name, else the one at the same place. */
function revisedSnapshot(old: SpecKeySnapshot, index: number, revised: readonly SpecKeySnapshot[]): SpecKeySnapshot | undefined {
  return (old.name ? revised.find(({ name }) => name === old.name) : undefined) ?? revised[index];
}
