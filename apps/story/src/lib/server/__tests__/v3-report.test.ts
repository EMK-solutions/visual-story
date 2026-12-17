import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { frameAreasDir } from '../frame-areas';
import { JUDGE_CRITERIA, judgeScores, v3Features, v3ReportMarkdown, type V3ReportRow } from '../v3-report';

const handAnswer = async (id: string): Promise<unknown> => JSON.parse(await readFile(path.join(frameAreasDir(), `${id}.answer.json`), 'utf8'));

describe('v3Features', () => {
  it('counts the areas, contents and presets of the planning board', async () => {
    const features = v3Features(await handAnswer('fa-planning-board'));
    expect(features.pictures).toBe(12);
    expect(features.templates).toEqual(['grid']);
    expect(features.contents).toMatchObject({ slots: 7, column: 22 });
    expect(features.presets).toMatchObject({ stagger: 5, texts: 1, dim: 5 });
  });

  it('counts the free pictures, cameras and via of a place with a route', async () => {
    const features = v3Features(await handAnswer('fa-place-route'));
    expect(features.withoutAreas).toBe(3);
    expect(features.presets.camera).toBeGreaterThan(0);
    expect(features.presets.via).toBeGreaterThan(0);
  });

  it('counts a diagram by its name', async () => {
    expect(v3Features(await handAnswer('fa-food-bank-history')).contents['diagram:timeline']).toBe(1);
  });

  it('counts nothing in an empty answer', () => {
    const features = v3Features({});
    expect(features).toMatchObject({ pictures: 0, withoutAreas: 0, templates: [], splits: 0, contents: {} });
    expect(Object.values(features.presets).every((count) => count === 0)).toBe(true);
    expect(v3Features(null).pictures).toBe(0);
  });
});

const SCORES = Object.fromEntries(JUDGE_CRITERIA.map((criterion, index) => [criterion, { score: (index % 5) + 1, reason: 'r' }]));

describe('judgeScores', () => {
  it('reads the verdict and the scores of a judge.json', () => {
    const judge = { patternId: 'GAL-UC-01', versionId: 'v3-sol', answer: { verdict: 'fix', summary: 's', issues: [], scores: SCORES } };
    expect(judgeScores(judge)).toEqual({ verdict: 'fix', scores: { meaning: 1, clarity: 2, style: 3, layout: 4, flow: 5, accuracy: 1 } });
    expect(judgeScores(null)).toBeNull();
  });
});

describe('v3ReportMarkdown', () => {
  const features = v3Features({});
  const row = (story: string, model: string, judged: boolean): V3ReportRow => ({
    story,
    model,
    isAgent: model.startsWith('claude'),
    attempts: [3, 0],
    faultsLeft: 0,
    costUsd: judged ? 0.21 : null,
    draft: judged ? judgeScores({ answer: { verdict: 'good', scores: SCORES } }) : null,
    hand: judgeScores({ answer: { verdict: 'good', scores: SCORES } }),
    features,
    handFeatures: features,
  });

  it('has two tables with one row per draft, a missing judge as a dash', () => {
    const text = v3ReportMarkdown([row('fa-org-chart', 'gpt-6.2-sol', true), row('fa-genetics', 'claude-opus-5-5', false)]);
    const tableRows = text.split('\n').filter((line) => line.startsWith('| fa-'));
    expect(text.match(/^### /gm)).toHaveLength(2);
    expect(tableRows).toHaveLength(4);
    expect(tableRows[0]).toContain('GPT-6.2 Sol');
    expect(tableRows[1]).toContain('Opus 5.5 (agent)');
    expect(tableRows[1]).toContain('— / good');
  });
});
