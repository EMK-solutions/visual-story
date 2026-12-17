import { describe, expect, it } from 'vitest';
import { beyondSlidesStory } from '@visual-flow/story-core';
import { contentDetail, elementRows, snapshotRows, speechRows, structureCounts, transitionRows } from '../story-structure';

const project = beyondSlidesStory();

describe('story structure summaries', () => {
  it('counts the demo hierarchy', () => {
    const counts = structureCounts(project);
    expect(counts).toMatchObject({ scenes: 4, beats: 11, snapshots: 9, keySnapshots: 7, interimSnapshots: 2, customIcons: 1 });
    expect(counts.elements).toBe(project.story.elements.length);
    expect(counts.durationSeconds).toBeGreaterThan(30);
  });

  it('lists which beats use each snapshot, including a join and a return', () => {
    const cycle = snapshotRows(project).find((row) => row.id === 'cycle');
    expect(cycle?.usedBy).toEqual(['beat-cycle', 'beat-cycle-join', 'beat-back']);
    expect(snapshotRows(project).find((row) => row.id === 'inside-chart')?.parent).toBe('cycle');
  });

  it('describes content, tone and visibility per element', () => {
    const idea = elementRows(project).find((row) => row.id === 'idea');
    expect(idea).toMatchObject({ kind: 'shape', detail: 'circle', tone: 'accent' });
    expect(idea?.shownIn).toBeGreaterThanOrEqual(8);
    expect(contentDetail({ kind: 'connector', fromId: 'a', toId: 'b', flow: 'forward' })).toBe('a → b (flow)');
    expect(contentDetail({ kind: 'map', map: 'western-europe' })).toBe('western-europe');
    expect(contentDetail({ kind: 'map-region', region: 'western-europe/CH' })).toBe('western-europe/CH');
    expect(contentDetail({ kind: 'marker', lon: 8.5417, lat: 47.3769 })).toBe('8.5417, 47.3769');
    expect(contentDetail({ kind: 'legend', mapId: 'europe' })).toBe('legend of europe');
  });

  it('marks estimated speech and resolves default move settings', () => {
    const speech = speechRows(project);
    expect(speech.find((row) => row.id === 'say-cut')).toMatchObject({ seconds: 1, isEstimated: false });
    expect(speech.find((row) => row.id === 'say-deck')?.isEstimated).toBe(true);
    expect(transitionRows(project).find((row) => row.id === 'dive')).toMatchObject({ route: 'cycle → inside-chart', ease: 'settle' });
  });
});
