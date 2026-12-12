import { describe, expect, it } from 'vitest';
import { SPEC_LAYOUTS, layoutEntry, type SpecLayoutEntry } from '../layouts/catalogue';
import { exampleSnapshots, layoutCatalogueText } from '../layouts/catalogue-text';
import { isReleasedField, RELEASED_LAYOUTS, RELEASED_LOOKS, RELEASED_OTHERS } from '../layouts/released';
import { compactSnapshot } from '../spec-draft';
import { SPEC_LAYOUT_NAMES, SPEC_LOOKS, SPEC_OTHERS } from '../spec-fields';
import { bodyItems, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { LAYOUT_RULES } from '../verbs/place-layouts';
import { draftHints } from '../verbs/spec-hints';

const named = (entries: readonly SpecLayoutEntry[]) => entries.map((entry) => [entry.name, entry] as const);
const built = SPEC_LAYOUTS.filter((entry) => !entry.arrivesIn);
const rulesOf = (name: string): { needsMain: boolean } | undefined => Object.entries(LAYOUT_RULES).find(([layout]) => layout === name)?.[1];

/** The fields an example sets, without its name and layout. */
const fieldsOf = (snapshot: SpecKeySnapshot): string[] =>
  Object.entries(snapshot)
    .filter(([key, value]) => !['name', 'layout'].includes(key) && !(Array.isArray(value) && value.length === 0))
    .map(([key]) => key);

describe('layout registry', () => {
  it('has one entry per layout', () => {
    expect(SPEC_LAYOUTS.map((entry) => entry.name)).toEqual([...SPEC_LAYOUT_NAMES]);
  });

  it('releases only words the spec has, and layouts that are built', () => {
    expect(SPEC_LAYOUT_NAMES).toEqual(expect.arrayContaining([...RELEASED_LAYOUTS]));
    expect(SPEC_LOOKS).toEqual(expect.arrayContaining([...RELEASED_LOOKS]));
    expect(SPEC_OTHERS).toEqual(expect.arrayContaining([...RELEASED_OTHERS]));
    expect(built.map((entry) => entry.name)).toEqual(expect.arrayContaining([...RELEASED_LAYOUTS]));
  });

  it.each(named(SPEC_LAYOUTS.filter(({ name }) => rulesOf(name))))('%s agrees with the place verb on main', (name, entry) => {
    expect(entry.needsMain).toBe(rulesOf(name)?.needsMain);
  });

  it.each(named(built.filter((entry) => entry.needsMain)))('%s has a word for its main element', (_name, entry) => {
    expect(entry.mainWord).toMatch(/^the element /);
  });

  it.each(named(built))('%s has examples that parse, name it, and set only fields their layout reads', (name, entry) => {
    expect(entry.examples.length).toBeGreaterThan(0);
    for (const { spec } of entry.examples) {
      const snapshots = exampleSnapshots(spec);
      expect(snapshots.map((snapshot) => snapshot.layout)).toContain(name);
      for (const snapshot of snapshots) {
        const own = layoutEntry(snapshot)!;
        expect(fieldsOf(snapshot).filter((field) => field !== 'via' && !own.reads.some((read) => read === field))).toEqual([]);
        expect(snapshot.main !== undefined).toBe(own.needsMain);
        expect(bodyItems(snapshot).length).toBeGreaterThanOrEqual(own.items.min);
        expect(bodyItems(snapshot).length).toBeLessThanOrEqual(own.items.max ?? Infinity);
      }
    }
  });

  it.each(built.flatMap(({ examples }) => examples.map(({ brief, spec }) => [brief, spec] as const)))('compiles the example "%s", without a hint', (_brief, spec) => {
    const parsed: StoryboardSpec = { title: 'Example', scenes: [{ title: 'Example', snapshots: exampleSnapshots(spec) }] };
    expect(compileStoryboardSpec(parsed).issues).toEqual([]);
    expect(draftHints(parsed)).toEqual([]);
  });

  it('gives no brief word to two layouts', () => {
    const words = SPEC_LAYOUTS.flatMap((entry) => entry.briefWords.map((word) => word.toLowerCase()));
    expect(new Set(words).size).toBe(words.length);
  });

  it('finds the entry of a key snapshot without a layout', () => {
    expect(layoutEntry({ items: [{ label: 'One' }], say: [] })?.name).toBe('center');
    expect(layoutEntry({ via: { move: 'back' }, items: [], say: [] })).toBeUndefined();
  });

  it.each(named(SPEC_LAYOUTS.filter(({ name }) => RELEASED_LAYOUTS.includes(name))))('shows %s in the text with its words, fields and examples', (name, entry) => {
    const text = layoutCatalogueText();
    expect(text).toContain(`### ${name}\n${entry.picture}`);
    for (const word of entry.briefWords) expect(text).toContain(word);
    for (const field of entry.reads.filter(isReleasedField)) expect(text).toContain(`\`${field}\``);
    for (const { brief, spec } of entry.examples) {
      expect(text).toContain(`"${brief}"`);
      for (const snapshot of exampleSnapshots(spec)) expect(text).toContain(compactSnapshot(snapshot));
    }
  });

  it('shows no word in the text that is not released', () => {
    const text = layoutCatalogueText();
    for (const { name } of SPEC_LAYOUTS.filter((entry) => !RELEASED_LAYOUTS.includes(entry.name))) expect(text).not.toContain(`### ${name}`);
    for (const field of SPEC_LAYOUTS.flatMap((entry) => entry.reads).filter((each) => !isReleasedField(each))) expect(text).not.toContain(`\`${field}\``);
  });
});
