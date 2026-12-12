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
    `Every layout also reads ${fieldNames(SHARED_FIELDS)}. Defaults, unless a layout names another: ${defaultsText(SHARED_DEFAULTS)}.`,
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

/** What nearly every layout starts from, said once. */
const SHARED_DEFAULTS: SpecLayoutEntry['defaults'] = { size: 'normal', reveal: 'one-by-one' };

/** `size` "large", `lines` true. `largeFor`: the numbers of items that are large without a word. */
function defaultsText(defaults: SpecLayoutEntry['defaults'], largeFor?: SpecLayoutEntry['largeFor']): string {
  const values = Object.entries(defaults).map(([name, value]) => `\`${name}\` ${JSON.stringify(value)}${name === 'mainLook' ? ' (a new main)' : ''}`);
  return [...values, ...(largeFor ? [`\`size\` "large" with ${largeFor.join(' to ')} items`] : [])].join(', ');
}

/** A layout in one line of rules and its examples. */
function entryText({ name, picture, reads, defaults, largeFor, insteadUse, examples }: SpecLayoutEntry): string {
  const own = reads.filter((field) => !SHARED_FIELDS.includes(field) && isReleasedField(field));
  const special = Object.fromEntries(Object.entries(defaults).filter(([key, value]) => SHARED_DEFAULTS[key as keyof typeof SHARED_DEFAULTS] !== value));
  const rules = defaultsText(special, largeFor);
  return [
    `### ${name}`,
    picture,
    [`Reads ${fieldNames(own)}.`, ...(rules ? [`Default ${rules}.`] : []), ...(insteadUse ? [insteadUse] : [])].join(' '),
    ...examples.map(({ brief, spec }) => `- "${brief}" → ${exampleSnapshots(spec).map((snapshot) => `\`${compactSnapshot(snapshot)}\``).join(', then ')}`),
  ].join('\n');
}

/** The key snapshots of a catalogue example. */
export function exampleSnapshots(text: string): SpecKeySnapshot[] {
  const parsed = parseStoryboardSpec(`# Example\n\n## Example\n${text}`);
  if (!parsed.ok) throw new Error(`A catalogue example does not parse:\n${parsed.issues.join('\n')}`);
  return parsed.spec.scenes.flatMap((scene) => scene.snapshots);
}
