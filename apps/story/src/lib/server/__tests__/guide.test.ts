import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { SPEC_LAYOUT_NAMES, SPEC_LOOKS, VIA_KEYS, checkNarrationDraft, checkSpecDraft, narrationDraftJsonSchema, specDraftJsonSchema, splitSegments, timeHints } from '@visual-flow/story-core';
import { loadScriptSpecGuide, loadSpecGuide, scriptGuideOf } from '../guide';
import { isKnownIcon } from '../icons';

const MAX_CHARACTERS = 26_900;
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

  it('names every layout and look', () => {
    for (const name of [...SPEC_LAYOUT_NAMES, ...SPEC_LOOKS]) expect(guide).toContain(`\`${name}\``);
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

const MAX_SCRIPT_CHARACTERS = 30_000;
const SECTION = '## Pictures for a given script';
const scriptGuide = await loadScriptSpecGuide();
const DOCS = new URL('../../../../../../docs/product-modules/story/', import.meta.url);
const SCRIPTS = new URL('../../../../scripts/', import.meta.url);
const NARRATIONS = ['script-first-weeks', 'script-media-library', 'script-quarter-review', 'script-warehouse'];

const fenced = (language: string): string[] => [...scriptGuide.matchAll(new RegExp(`\`\`\`${language}\\r?\\n([\\s\\S]*?)\`\`\``, 'g'))].map((match) => match[1] ?? '');

/** The script of the example: its segments with their seconds. */
function exampleScript(): { texts: string[]; seconds: number[] } {
  const rows = [...(fenced('text')[0] ?? '').matchAll(/^(\d+) \((\d+\.\d) s\) (.+)$/gm)];
  expect(rows.map(([, number]) => Number(number))).toEqual(rows.map((_, index) => index + 1));
  return { texts: rows.map((row) => row[3] ?? ''), seconds: rows.map((row) => Number(row[2])) };
}

describe('the guide for a brief', () => {
  it('has nothing of the part for a given script', () => {
    expect(guide).not.toMatch(/given script|segment/i);
    expect(guide).toContain('## A full example');
    expect(guide.endsWith('```')).toBe(true);
  });
});

describe('the guide for a given script', () => {
  it('fills in every placeholder and stays short', () => {
    expect(scriptGuide).not.toContain('{{');
    expect(scriptGuide.length).toBeLessThan(MAX_SCRIPT_CHARACTERS);
  });

  it('has its part and not the example of a brief', () => {
    expect(scriptGuide).toContain(SECTION);
    expect(scriptGuide).not.toContain('A full example');
    expect(scriptGuide).not.toContain('Face detection');
    expect(scriptGuide).not.toContain('One spoken sentence.');
    expect(scriptGuide).not.toContain('Media Library');
    expect(scriptGuide).toContain('// 1 to 6');
    expect(scriptGuide).toContain('"say": [[1], [2, 3]]');
  });

  it.each([...new Set(propertyNames(narrationDraftJsonSchema()))])('names the field %s', (name) => {
    expect(scriptGuide).toMatch(new RegExp(`["\`]${name}["\`]`));
  });

  it('shows one example, which the checker accepts without a hint', () => {
    const { texts, seconds } = exampleScript();
    expect(texts).toHaveLength(10);
    expect(splitSegments(texts.join('\n')).map(({ text }) => text)).toEqual(texts);
    expect(fenced('json')).toHaveLength(1);
    const checked = checkNarrationDraft(fenced('json')[0] ?? '', texts, { isKnownIcon });
    expect(checked).toMatchObject({ ok: true, issues: [], hints: [] });
    expect(timeHints(checked.spec!, seconds)).toEqual([]);
  });

  it('shows only icons the player can draw', () => {
    const used = [...scriptGuide.matchAll(/"icon": ?"([^"]+)"/g)].map((match) => `lucide:${match[1]}`);
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((icon) => !isKnownIcon(icon))).toEqual([]);
  });

  it.each(NARRATIONS)('has no segment of the test script %s', async (name) => {
    const segments = splitSegments(await readFile(new URL(`${name}.narration.md`, SCRIPTS), 'utf8')).map(({ text }) => text);
    expect(segments.length).toBeGreaterThan(0);
    expect(segments.filter((text) => scriptGuide.toLowerCase().includes(text.toLowerCase()))).toEqual([]);
  });

  it('throws when the guide file lost what is cut or replaced', async () => {
    const file = (await readFile(new URL('storyboard-spec-guide.md', DOCS), 'utf8')).replace(/\r\n/g, '\n');
    expect(scriptGuideOf(file)).toContain(SECTION);
    for (const [part, issue] of [
      [SECTION, 'no heading'],
      ['## A full example', 'no heading'],
      ['// 1 to 3', 'no line'],
      ['"title": [{ "label": "AI Media Library", "icon": "layers"', 'no line'],
      ['["One spoken sentence."]', 'no line'],
    ] as const) {
      expect(file).toContain(part);
      expect(() => scriptGuideOf(file.replace(part, 'Another text'))).toThrow(issue);
    }
    expect(() => scriptGuideOf(`${file}\n## A later part\n`)).toThrow('must be the last part');
  });
});
