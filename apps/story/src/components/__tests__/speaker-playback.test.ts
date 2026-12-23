// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { nextStop, projectDuration, resolveTimeline, speakerOf, stillTime, stopTime, storylineOutline, type Project, type ViewBox } from '@visual-flow/story-core';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPEAKER_IDS, speakerStory } from '../speaker-demos';
import { Stage } from '../Stage';
import { backTime } from '../viewer-time';

/** The stories with a speaker as they are played: auto-play, steps and the slider all ask the stage for a time. */

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** A stage that stays on the page: its markup for each new time. */
function stageOf(project: Project): (timeSeconds: number) => HTMLElement {
  const { container, rerender } = render(createElement(Stage, { project, timeSeconds: 0 }));
  return (timeSeconds) => {
    rerender(createElement(Stage, { project, timeSeconds }));
    return container.querySelector<HTMLElement>('.stage-canvas') ?? expect.fail('no stage');
  };
}

function slotOn(stage: HTMLElement): ViewBox | null {
  const style = stage.querySelector<HTMLElement>('[data-testid="speaker"]')?.style;
  return style ? { x: Number.parseFloat(style.left), y: Number.parseFloat(style.top), width: Number.parseFloat(style.width), height: Number.parseFloat(style.height) } : null;
}

const movesOf = (project: Project) => resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition');

describe.each(SPEAKER_IDS)('%s, played', (id) => {
  const project = speakerStory(id);
  const slotOf = (snapshotId: string): ViewBox | null => {
    const snapshot = project.story.snapshots.find((each) => each.id === snapshotId) ?? expect.fail(`no picture ${snapshotId}`);
    return speakerOf(project, snapshot)?.slot ?? null;
  };

  it('draws every move, before, in and after it', () => {
    const show = stageOf(project);
    for (const { startSeconds, durationSeconds } of movesOf(project)) {
      for (const time of [startSeconds - 0.5, startSeconds + durationSeconds / 2, startSeconds + durationSeconds + 0.5]) {
        expect(show(time).querySelector('[data-testid="viewport"]')).not.toBeNull();
      }
    }
  });

  it('comes to rest with the speaker of the picture, a step forward and a step back', () => {
    const show = stageOf(project);
    const outline = storylineOutline(project);
    const [first, ...others] = outline.stops;
    let time = stopTime(first ?? expect.fail('no stop'));
    for (const stop of others) {
      const next = nextStop(outline, time);
      expect(next?.snapshotId).toBe(stop.snapshotId);
      time = stopTime(stop);
      expect(slotOn(show(time)), stop.snapshotId).toEqual(slotOf(stop.snapshotId));
    }
    for (const stop of [first, ...others.slice(0, -1)].reverse()) {
      time = backTime(outline, time) ?? expect.fail('no way back');
      expect(slotOn(show(time)), stop?.snapshotId).toEqual(slotOf(stop?.snapshotId ?? ''));
    }
    expect(time).toBeLessThanOrEqual(stopTime(first!));
    expect(stillTime(first!)).toBeLessThan(projectDuration(project));
  });

  it('draws one moment of a move the same whichever way it is reached', () => {
    const show = stageOf(project);
    for (const { startSeconds, durationSeconds } of movesOf(project)) {
      const at = (share: number): string => show(startSeconds + durationSeconds * share).outerHTML;
      const [into, on] = [at(0.3), at(0.7)];
      expect([at(0.3), at(0.7)]).toEqual([into, on]);
      expect(on).not.toBe(into);
    }
  });
});
