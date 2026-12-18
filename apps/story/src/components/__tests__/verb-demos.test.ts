import { describe, expect, it } from 'vitest';
import { validateProject } from '@visual-flow/story-core';
import { DEMO_STORIES } from '../demo-stories';
import { placeOf, STORY_SECTIONS } from '../story-sections';
import { VERB_DEMOS, verbDemoStory, type VerbDemoFixtureId } from '../verb-demos';

/** Every verb of the story script, `drill` aside (another name of `zoom`). */
const VERBS = ['grow', 'back', 'reshape', 'zoom', 'travel', 'explain', 'focus', 'decompose', 'regroup', 'boxes', 'recompose', 'count', 'connect', 'highlight', 'mark', 'open', 'swap', 'tilt', 'place'];

const verbsOf = (script: unknown): string[] => [...JSON.stringify(script).matchAll(/"verb":"([a-z-]+)"/g)].map((match) => match[1] as string);

/** The verb demos of the map verbs, listed in Maps; the others are in Patterns. */
const MAP_VERB_DEMOS = ['verb-highlight', 'verb-mark', 'verb-zoom-region', 'verb-open', 'verb-swap', 'verb-raise', 'verb-corner'];

describe('the verb demos', () => {
  const listed = STORY_SECTIONS.flatMap(({ groups }) => groups.flatMap(({ rows }) => rows.map(({ id }) => id)));

  it('show every verb of the story script at least once', () => {
    const shown = new Set(listed.flatMap((id) => (id in VERB_DEMOS ? verbsOf(VERB_DEMOS[id as VerbDemoFixtureId].script) : [])).map((verb) => (verb === 'drill' ? 'zoom' : verb)));
    expect(VERBS.filter((verb) => !shown.has(verb))).toEqual([]);
  });

  it('places each verb demo: the map verbs in Maps, the others in Patterns', () => {
    for (const id of Object.keys(VERB_DEMOS) as VerbDemoFixtureId[]) {
      expect(placeOf(id, 'v1')?.section.id, id).toBe(MAP_VERB_DEMOS.includes(id) ? 'maps' : 'patterns');
      expect(DEMO_STORIES[id], id).toBeDefined();
    }
  });

  it.each(Object.keys(VERB_DEMOS))('compiles %s to a valid project', (id) => {
    const project = verbDemoStory(id as VerbDemoFixtureId);
    expect(validateProject(project).ok).toBe(true);
  });
});
