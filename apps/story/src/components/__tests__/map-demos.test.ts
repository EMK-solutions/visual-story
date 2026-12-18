import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateProject } from '@visual-flow/story-core';
import { DEMO_STORIES, type FixtureId } from '../demo-stories';
import { MAP_DEMOS, mapDemoStory, type MapDemoFixtureId } from '../map-demos';
import { placeOf, STORY_SECTIONS } from '../story-sections';
import { VERB_DEMOS } from '../verb-demos';

interface CatalogueCase {
  id: string;
  title: string;
  subCategory: string;
}

/** The map cases of the catalogue, with the `## ` sub-category each is under, and the sub-categories in order. */
function readCatalogue(): { cases: CatalogueCase[]; subCategories: string[] } {
  const text = readFileSync(path.join(process.cwd(), '..', '..', 'docs/product-modules/story/use-cases/maps.md'), 'utf8');
  const cases: CatalogueCase[] = [];
  const subCategories: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const heading = /^## (.+)$/.exec(line);
    if (heading?.[1]) subCategories.push(heading[1].trim());
    const entry = /^### UC-MAP-(\d{3}): (.+)$/.exec(line);
    const subCategory = subCategories.at(-1);
    if (entry?.[1] && entry[2] && subCategory) cases.push({ id: `uc-map-${entry[1]}`, title: entry[2].trim(), subCategory });
  }
  return { cases, subCategories };
}

const CATALOGUE = readCatalogue();
const caseOf = (id: string): CatalogueCase | undefined => CATALOGUE.cases.find((one) => one.id === id);
const IDS = Object.keys(MAP_DEMOS) as MapDemoFixtureId[];

describe('the map demos', () => {
  it('has a demo for every map use case script but the two verb demos', () => {
    const scripts = readdirSync(path.join(process.cwd(), 'scripts'))
      .filter((name) => /^uc-map-\d{3}\.script\.json$/.test(name))
      .map((name) => name.replace('.script.json', ''))
      .filter((id) => id !== 'uc-map-005' && id !== 'uc-map-012')
      .sort();
    expect([...IDS].sort()).toEqual(scripts);
  });

  it('names each demo by its catalogue title', () => {
    for (const id of IDS) expect(MAP_DEMOS[id].label, id).toBe(caseOf(id)?.title);
  });

  it("keeps the script's own id", () => {
    for (const id of IDS) expect(MAP_DEMOS[id].script.id, id).toBe(id);
  });

  it.each(IDS)('compiles %s to a valid project', (id) => {
    expect(validateProject(mapDemoStory(id)).ok).toBe(true);
    expect(DEMO_STORIES[id].label).toBe(MAP_DEMOS[id].label);
  });

  it('lists each map use case in Maps, in the group of its catalogue sub-category', () => {
    const verbCases: Array<[FixtureId, string]> = [
      ['verb-mark', VERB_DEMOS['verb-mark'].script.id],
      ['verb-swap', VERB_DEMOS['verb-swap'].script.id],
    ];
    const all: Array<[FixtureId, string]> = [...IDS.map((id): [FixtureId, string] => [id, id]), ...verbCases];
    for (const [id, catalogueId] of all) {
      const place = placeOf(id, 'v1');
      expect(place?.section.id, id).toBe('maps');
      expect(place?.group.title, id).toBe(caseOf(catalogueId)?.subCategory);
    }
  });

  it("has the catalogue's sub-categories that have a story, in catalogue order", () => {
    const maps = STORY_SECTIONS.find((section) => section.id === 'maps');
    expect(maps?.groups.map((group) => group.title)).toEqual(CATALOGUE.subCategories.filter((title) => title !== 'Routes'));
  });
});
