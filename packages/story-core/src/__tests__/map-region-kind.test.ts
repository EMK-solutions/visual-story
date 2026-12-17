import { describe, expect, it } from 'vitest';
import { KIND_REGISTRY, RENAMED_KINDS, withCurrentKind } from '../kinds';
import { loadProject, parseProject } from '../load';
import type { Project } from '../types';
import { validateProject } from '../validate';
import type { ScriptElement } from '../verbs/cards';
import { mapElements } from '../verbs/map-elements';
import { light, mapStory } from './map-helpers';
import { compile } from './place-helpers';

const asOld = (project: Project): unknown => {
  const old = JSON.parse(JSON.stringify(project)) as Project;
  for (const element of old.story.elements) if (element.content.kind === 'map-region') (element.content as { kind: string }).kind = 'region';
  return old;
};

describe('withCurrentKind', () => {
  it('names the old kind as the current one, without changing its input', () => {
    const input = { kind: 'region', region: 'western-europe/CH', value: 3 };
    expect(withCurrentKind(input)).toEqual({ kind: 'map-region', region: 'western-europe/CH', value: 3 });
    expect(input.kind).toBe('region');
  });

  it('returns anything else as it came', () => {
    for (const value of [{ kind: 'map-region', region: 'western-europe/CH' }, { kind: 'text', text: 'A' }, {}, { kind: 'toString' }, { kind: 'constructor' }, { kind: 3 }]) {
      expect(withCurrentKind(value)).toBe(value);
    }
    const list = ['region'];
    expect(withCurrentKind(null)).toBeNull();
    expect(withCurrentKind('region')).toBe('region');
    expect(withCurrentKind(list)).toBe(list);
    expect(withCurrentKind(undefined)).toBeUndefined();
  });

  it('renames only to kinds that exist, and never a kind that exists', () => {
    expect(RENAMED_KINDS.get('region')).toBe('map-region');
    for (const [old, current] of RENAMED_KINDS) {
      expect(Object.keys(KIND_REGISTRY)).toContain(current);
      expect(Object.keys(KIND_REGISTRY)).not.toContain(old);
    }
  });
});

describe('a story saved with the old kind', () => {
  it('loads as map-region', () => {
    const { project } = mapStory([light('europe-fr')]);
    const old = asOld(project);
    expect(JSON.stringify(old)).toContain('"kind":"region"');
    expect(loadProject(JSON.stringify(old))).toEqual(project);
    expect(parseProject(old)).toEqual(project);
    const result = validateProject(old);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.project.story.elements.some(({ content }) => (content.kind as string) === 'region')).toBe(false);
  });

  it('compiles in a script', () => {
    const [map, region] = mapElements({ id: 'm', content: { kind: 'map', map: 'western-europe', regions: ['CH'] } });
    const legacy = { ...region!, content: { kind: 'region', region: 'western-europe/CH' } } as unknown as ScriptElement;
    const { project, snapshots } = compile([map!, legacy], [light('m-ch')], { show: ['m'], line: 'Here.' });
    expect(project.story.elements.find(({ id }) => id === 'm-ch')?.content.kind).toBe('map-region');
    expect(snapshots.at(-1)?.states['m-ch']?.highlight).toBe(1);
  });

  it('still refuses a wrong kind', () => {
    const { project } = mapStory([light('europe-fr')]);
    const wrong = JSON.parse(JSON.stringify(project)) as Project;
    const region = wrong.story.elements.find(({ content }) => content.kind === 'map-region')!;
    (region.content as { kind: string }).kind = 'regions';
    const result = validateProject(wrong);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.some((issue) => issue.includes('content'))).toBe(true);
  });
});
