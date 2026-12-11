import { describe, expect, it } from 'vitest';
import { SPEC_LAYOUTS, SPEC_PATTERNS, layoutEntry } from '../layouts/catalogue';
import { exampleSnapshots, layoutCatalogueText } from '../layouts/catalogue-text';
import { compactSnapshot } from '../spec-draft';
import { SPEC_LAYOUT_NAMES } from '../spec-fields';
import { bodyItems, type SpecKeySnapshot } from '../storyboard-spec';
import { LAYOUT_RULES } from '../verbs/place-layouts';

const entries = SPEC_LAYOUTS.map((entry) => [entry.name, entry] as const);

/** The fields an example sets, without its name and layout. */
const fieldsOf = (snapshot: SpecKeySnapshot): string[] =>
  Object.entries(snapshot)
    .filter(([key, value]) => !['name', 'layout', 'pattern'].includes(key) && !(Array.isArray(value) && value.length === 0))
    .map(([key]) => key);

describe('layout registry', () => {
  it('has one entry per layout and zoom pattern', () => {
    expect(SPEC_LAYOUTS.map((entry) => entry.name)).toEqual([...SPEC_LAYOUT_NAMES, ...SPEC_PATTERNS]);
  });

  it.each(SPEC_LAYOUT_NAMES)('%s agrees with the place verb on main', (name) => {
    expect(SPEC_LAYOUTS.find((entry) => entry.name === name)?.needsMain).toBe(LAYOUT_RULES[name].needsMain);
  });

  it.each(entries)('%s has examples that parse, name it, and set only fields their layout reads', (name, entry) => {
    expect(entry.examples.length).toBeGreaterThan(0);
    for (const { spec } of entry.examples) {
      const snapshots = exampleSnapshots(spec);
      expect(snapshots.map((snapshot) => snapshot.pattern ?? snapshot.layout)).toContain(name);
      for (const snapshot of snapshots) {
        const own = layoutEntry(snapshot)!;
        expect(fieldsOf(snapshot).filter((field) => !own.reads.some((read) => read === field))).toEqual([]);
        expect(snapshot.main !== undefined).toBe(own.needsMain);
        expect(bodyItems(snapshot).length).toBeGreaterThanOrEqual(own.items.min);
        expect(bodyItems(snapshot).length).toBeLessThanOrEqual(own.items.max ?? Infinity);
      }
    }
  });

  it('gives no brief word to two layouts', () => {
    const words = SPEC_LAYOUTS.flatMap((entry) => entry.briefWords.map((word) => word.toLowerCase()));
    expect(new Set(words).size).toBe(words.length);
  });

  it('finds the entry of a key snapshot without a layout', () => {
    expect(layoutEntry({ items: [{ label: 'One' }], say: [] })?.name).toBe('center');
    expect(layoutEntry({ pattern: 'rail-detail', items: [], say: [] })?.name).toBe('rail-detail');
    expect(layoutEntry({ pattern: 'intro', items: [], say: [] })).toBeUndefined();
  });

  it.each(entries)('shows %s in the text with its words, fields and examples', (name, entry) => {
    const text = layoutCatalogueText();
    expect(text).toContain(`### ${name}\n${entry.picture}`);
    for (const word of entry.briefWords) expect(text).toContain(word);
    for (const field of entry.reads) expect(text).toContain(`\`${field}\``);
    for (const { brief, spec } of entry.examples) {
      expect(text).toContain(`"${brief}"`);
      for (const snapshot of exampleSnapshots(spec)) expect(text).toContain(compactSnapshot(snapshot));
    }
  });
});
