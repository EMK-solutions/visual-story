import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { RELEASED_LAYOUTS, RELEASED_LOOKS, VIA_KEYS, checkSpecDraft, specDraftJsonSchema } from '@visual-flow/story-core';
import { loadSpecGuide } from '../guide';
import { isKnownIcon } from '../icons';

const MAX_CHARACTERS = 24_500;
/** The guide read as one prompt; every chapter must earn its place. */
const guide = await loadSpecGuide();

/** Every property name of a JSON Schema, at any depth. */
function propertyNames(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(propertyNames);
  if (!node || typeof node !== 'object') return [];
  return Object.entries(node).flatMap(([key, value]) => [...(key === 'properties' && value && typeof value === 'object' ? Object.keys(value) : []), ...propertyNames(value)]);
}

describe('the storyboard spec guide', () => {
  it('fills in every placeholder and stays short', () => {
    expect(guide).not.toContain('{{');
    expect(guide.length).toBeLessThan(MAX_CHARACTERS);
  });

  it.each([...new Set(propertyNames(specDraftJsonSchema()))])('names the field %s', (name) => {
    expect(guide).toMatch(new RegExp(`["\`]${name}["\`]`));
  });

  it('names every via', () => {
    for (const name of VIA_KEYS) expect(guide).toContain(`| \`${name}\` |`);
  });

  it('names every released layout and look', () => {
    for (const name of [...RELEASED_LAYOUTS, ...RELEASED_LOOKS]) expect(guide).toContain(`\`${name}\``);
  });

  it('uses the JSON names of the fields only', () => {
    expect(guide).not.toMatch(/title-layout|main-look|`grid:/);
  });

  it('shows a full example that the checker accepts', () => {
    const examples = [...guide.matchAll(/```json\r?\n([\s\S]*?)```/g)].map((match) => match[1] ?? '');
    expect(examples).toHaveLength(1);
    for (const example of examples) expect(checkSpecDraft(example).issues).toEqual([]);
  });

  it('shows only icons the player can draw', () => {
    const used = [...guide.matchAll(/"icon": ?"([^"]+)"/g)].map((match) => `lucide:${match[1]}`);
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((icon) => !isKnownIcon(icon))).toEqual([]);
  });

  it('does not send the note for people', async () => {
    const file = await readFile(new URL('../../../../../../docs/product-modules/story/storyboard-spec-guide.md', import.meta.url), 'utf8');
    expect(file).toContain('This file holds');
    expect(guide).not.toContain('This file holds');
  });
});
