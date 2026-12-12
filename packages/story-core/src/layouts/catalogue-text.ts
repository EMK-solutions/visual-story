import { compactSnapshot } from '../spec-draft';
import { parseStoryboardSpec, type SpecKeySnapshot } from '../storyboard-spec';
import { SHARED_FIELDS, SPEC_LAYOUTS, SPEC_PATTERNS, type SpecFieldKey, type SpecLayoutEntry } from './catalogue';

/** The layouts as the spec guide shows them to a model, in the JSON it answers in. */
export function layoutCatalogueText(): string {
  return [
    '| layout | words in the brief |',
    '|---|---|',
    ...SPEC_LAYOUTS.map((entry) => `| ${entry.name} | ${entry.briefWords.join(' · ')} |`),
    '',
    `Every layout but ${SPEC_PATTERNS.join(' and ')} also reads ${fieldNames(SHARED_FIELDS)}.`,
    '',
    SPEC_LAYOUTS.map(entryText).join('\n\n'),
  ].join('\n');
}

const fieldNames = (fields: readonly SpecFieldKey[]): string => fields.map((name) => `\`${name}\``).join(', ');

function entryText(entry: SpecLayoutEntry): string {
  const isPattern = SPEC_PATTERNS.some((name) => name === entry.name);
  const own = isPattern ? entry.reads : entry.reads.filter((name) => !SHARED_FIELDS.includes(name));
  const defaults = Object.entries(entry.defaults).map(([name, value]) => `\`${name}\` ${JSON.stringify(value)}${name === 'mainLook' ? ' (a new main)' : ''}`);
  return [
    `### ${entry.name}`,
    entry.picture,
    `Reads: ${isPattern ? 'only ' : ''}${fieldNames(own)}. Defaults: ${defaults.join(', ')}.`,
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
