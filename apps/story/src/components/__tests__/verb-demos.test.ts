import { describe, expect, it } from 'vitest';
import { validateProject } from '@visual-flow/story-core';
import { DEMO_STORIES } from '../demo-stories';
import { PLAYER_SECTIONS } from '../player-sections';
import { VERB_DEMOS, verbDemoStory, type VerbDemoFixtureId } from '../verb-demos';

/** Every verb of the story script, `drill` aside (another name of `zoom`). */
const VERBS = ['grow', 'back', 'reshape', 'zoom', 'travel', 'explain', 'focus', 'decompose', 'regroup', 'boxes', 'recompose', 'count', 'connect', 'highlight', 'mark', 'open', 'swap', 'tilt', 'place'];

const verbsOf = (script: unknown): string[] => [...JSON.stringify(script).matchAll(/"verb":"([a-z-]+)"/g)].map((match) => match[1] as string);

describe('the Motion verbs demos', () => {
  const section = PLAYER_SECTIONS.find(({ title }) => title === 'Motion verbs');
  const listed = section?.groups.flatMap(({ items }) => items) ?? [];

  it('show every verb of the story script at least once', () => {
    const shown = new Set(listed.flatMap((id) => (id in VERB_DEMOS ? verbsOf(VERB_DEMOS[id as VerbDemoFixtureId].script) : [])).map((verb) => (verb === 'drill' ? 'zoom' : verb)));
    expect(VERBS.filter((verb) => !shown.has(verb))).toEqual([]);
  });

  it('list every verb demo and only demos the player has', () => {
    expect(Object.keys(VERB_DEMOS).filter((id) => !listed.includes(id as VerbDemoFixtureId))).toEqual([]);
    expect(listed.filter((id) => !(id in DEMO_STORIES))).toEqual([]);
  });

  it.each(Object.keys(VERB_DEMOS))('compiles %s to a valid project', (id) => {
    const project = verbDemoStory(id as VerbDemoFixtureId);
    expect(validateProject(project).ok).toBe(true);
  });
});
