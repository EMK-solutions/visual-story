import { compactSnapshot } from '../spec-draft';
import { parseStoryboardSpec, type SpecKeySnapshot } from '../storyboard-spec';
import { SPEC_VIAS } from './via';
import { isReleasedField, RELEASED_LAYOUTS } from './released';
import { SHARED_FIELDS, SPEC_LAYOUTS, type SpecFieldKey, type SpecLayoutEntry } from './catalogue';

/** The released layouts as the spec guide shows them to a model, in the JSON it answers in. */
export function layoutCatalogueText(): string {
  const layouts = SPEC_LAYOUTS.filter(({ name }) => RELEASED_LAYOUTS.includes(name));
  return [
    '| layout | words in the brief |',
    '|---|---|',
    ...layouts.map((entry) => `| ${entry.name} | ${entry.briefWords.join(' · ')} |`),
    '',
    `Every layout also reads ${fieldNames(SHARED_FIELDS)}.`,
    '',
    layouts.map(entryText).join('\n\n'),
  ].join('\n');
}

/** The camera moves as the guide shows them: the JSON value of `via`, the words that ask for it and the picture. */
export function viaTableText(): string {
  return [
    '| `via` | words in the brief | what it does |',
    '|---|---|---|',
    ...SPEC_VIAS.map(({ name, briefWords, picture }) => `| \`${name.replace(' ', '-')}\` | ${briefWords.map((words) => `"${words}"`).join(', ')} | ${picture} |`),
  ].join('\n');
}

const fieldNames = (fields: readonly SpecFieldKey[]): string => fields.map((name) => `\`${name}\``).join(', ');

function entryText(entry: SpecLayoutEntry): string {
  const own = entry.reads.filter((name) => !SHARED_FIELDS.includes(name) && isReleasedField(name));
  const defaults = Object.entries(entry.defaults).map(([name, value]) => `\`${name}\` ${JSON.stringify(value)}${name === 'mainLook' ? ' (a new main)' : name === 'size' && entry.largeFor ? ` (with ${entry.largeFor.join(' to ')} items "large")` : ''}`);
  return [
    `### ${entry.name}`,
    entry.picture,
    `Reads: ${fieldNames(own)}. Defaults: ${defaults.join(', ')}.`,
    ...(entry.insteadUse ? [entry.insteadUse] : []),
    ...entry.examples.map(({ brief, spec }) => `- "${brief}" → ${exampleSnapshots(spec).map((snapshot) => `\`${compactSnapshot(snapshot)}\``).join(', then ')}`),
  ].join('\n');
}

/** The key snapshots of a catalogue example. */
export function exampleSnapshots(text: string): SpecKeySnapshot[] {
  const parsed = parseStoryboardSpec(`# Example\n\n## Example\n${text}`);
  if (!parsed.ok) throw new Error(`A catalogue example does not parse:\n${parsed.issues.join('\n')}`);
  return parsed.spec.scenes.flatMap((scene) => scene.snapshots);
}
