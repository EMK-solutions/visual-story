import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseProject, USE_CASE_DEMO_IDS, useCaseSpec, useCaseStory, type Project } from '@visual-flow/story-core';
import { elementOrigin, frameOrigins, keySnapshotIds } from '../frame-origins';

const V2_DIR = path.join(__dirname, '..', '..', '..', 'use-cases', 'v2');
const v2Ids = readdirSync(V2_DIR)
  .filter((name) => name.endsWith('.project.json'))
  .map((name) => name.slice(0, -'.project.json'.length));
const readJson = (name: string): unknown => JSON.parse(readFileSync(path.join(V2_DIR, name), 'utf8'));

const FA_DIR = path.join(__dirname, '..', '..', '..', 'frame-areas');
const FA_IDS = readdirSync(FA_DIR)
  .filter((name) => name.endsWith('.answer.json'))
  .map((name) => name.slice(0, -'.answer.json'.length));

describe('frameOrigins', () => {
  it.each(USE_CASE_DEMO_IDS)('finds the layout of every key snapshot of the v1 of %s', (id) => {
    const project = useCaseStory(id);
    const origins = frameOrigins(project, { kind: 'spec', spec: useCaseSpec(id) });
    const keys = keySnapshotIds(project);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.every((key) => origins.get(key)?.mode === 'layouts')).toBe(true);
  });

  it.each(v2Ids)('finds layouts or free for every key snapshot of the v2 of %s', (id) => {
    const project = parseProject(readJson(`${id}.project.json`)) as Project;
    const saved = readJson(`${id}.answer.json`) as { answer: unknown };
    const origins = frameOrigins(project, { kind: 'mixed', answer: saved.answer });
    const keys = keySnapshotIds(project);
    expect(keys.filter((key) => !origins.has(key))).toEqual([]);
  });

  it.each(FA_IDS)('finds every key snapshot of the v3 answer of %s, with its areas as written', (id) => {
    const project = parseProject(JSON.parse(readFileSync(path.join(FA_DIR, `${id}.project.json`), 'utf8'))) as Project;
    const answer: unknown = JSON.parse(readFileSync(path.join(FA_DIR, `${id}.answer.json`), 'utf8'));
    const origins = frameOrigins(project, { kind: 'v3', answer });
    const keys = keySnapshotIds(project);
    expect(keys.filter((key) => !origins.has(key))).toEqual([]);
    const withAreas = keys.filter((key) => (project.story.snapshots.find((snapshot) => snapshot.id === key)?.areas ?? []).length > 0);
    for (const key of withAreas) {
      const origin = origins.get(key);
      expect(origin?.mode === 'free' ? origin.areas : undefined, key).toBeDefined();
    }
  });

  it('claims nothing without a source', () => {
    expect(frameOrigins(useCaseStory('c05-quarterly-kpis'), null).size).toBe(0);
  });
});

describe('elementOrigin', () => {
  it('tells a drawing and an own icon from the engine kinds', () => {
    expect(elementOrigin({ id: 'a', content: { kind: 'drawing', viewBox: '0 0 10 10', nodes: [] } } as never).maker).toBe('custom');
    expect(elementOrigin({ id: 'b', content: { kind: 'icon', icon: 'custom:shelf' } }).maker).toBe('custom');
    expect(elementOrigin({ id: 'c', content: { kind: 'icon', icon: 'truck' } })).toEqual({ id: 'c', kind: 'icon', maker: 'built-in' });
  });
});
