import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileStoryboardSpec, crowdedSnapshots, formatStoryboardSpec, parseStoryboardSpec, APP_BOXES_SPEC, APP_CONTAINERS_SPEC, MEDIA_LIBRARY_SPEC, MEDIA_QUESTION_SPEC } from '@visual-flow/story-core';

const SCRIPTS = path.resolve(__dirname, '../../../../scripts');
const read = (name: string) => readFileSync(path.join(SCRIPTS, name), 'utf8').replace(/\r\n/g, '\n');

describe('the committed storyboard specs', () => {
  const names = readdirSync(SCRIPTS).filter((name) => name.endsWith('.spec.md'));

  it.each(names)('%s parses, compiles and has no crowded snapshot', (name) => {
    const parsed = parseStoryboardSpec(read(name));
    if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
    const result = compileStoryboardSpec(parsed.spec);
    if (!result.ok) throw new Error(result.issues.join('\n'));
    expect(crowdedSnapshots(result.project)).toEqual([]);
  });

  it.each([
    ['media-library', MEDIA_LIBRARY_SPEC],
    ['media-question', MEDIA_QUESTION_SPEC],
    ['app-boxes', APP_BOXES_SPEC],
    ['app-containers', APP_CONTAINERS_SPEC],
  ])('%s is the same spec as the fixture', (name, fixture) => {
    const text = (spec: string) => {
      const parsed = parseStoryboardSpec(spec);
      return parsed.ok ? formatStoryboardSpec(parsed.spec) : parsed.issues.join('\n');
    };
    expect(text(read(`${name}.spec.md`))).toBe(text(fixture));
  });
});
