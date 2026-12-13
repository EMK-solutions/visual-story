import { describe, expect, it } from 'vitest';
import { SILENCE_LIMIT_SECONDS, compileScript, crowdedSnapshots, describeMotionIssue, motionIssues, projectDuration, resolveTimeline, silences, stateAt, validateProject } from '../../index';
import { DEMO_IDS, DEMO_SCRIPTS, demo, wholeStory } from './maps-helpers';

describe('the demos of the cases with acceptance criteria', () => {
  it('are all in the list', () => {
    const files = Object.keys(import.meta.glob('../../../../../apps/story/scripts/uc-map-*.script.json', { eager: true, import: 'default' }));
    expect(files.map((path) => /([^/]+)\.script\.json$/.exec(path)?.[1]).sort()).toEqual([...DEMO_IDS].sort());
  });

  it.each(DEMO_IDS)('AC-COMMON-1 %s compiles and plays to the end', (id) => {
    const project = demo(id);
    expect(validateProject(project).ok).toBe(true);
    const spoken = resolveTimeline(project).segments.flatMap((segment) => (segment.kind === 'hold' && segment.durationSeconds > 0 ? [segment] : []));
    const lines = [DEMO_SCRIPTS[id].start.line, ...DEMO_SCRIPTS[id].scenes.flatMap(({ steps }) => steps.flatMap((step) => ('lines' in step ? step.lines : [step.line])))];
    expect(spoken.map(({ speechSegmentId }) => project.speech.segments.find((segment) => segment.id === speechSegmentId)?.text)).toEqual(lines);
    const last = spoken.at(-1)!;
    expect(last.startSeconds + last.durationSeconds).toBeCloseTo(projectDuration(project), 6);
    for (const seconds of wholeStory(project)) {
      const { camera, elements } = stateAt(project, seconds);
      const numbers = [camera.x, camera.y, camera.width, camera.height, ...elements.flatMap(({ x, y, width, height, opacity }) => [x, y, width, height, opacity])];
      expect(numbers.every(Number.isFinite), `at ${seconds} s`).toBe(true);
      expect(elements.some(({ visible, opacity }) => visible && opacity > 0), `something shows at ${seconds} s`).toBe(true);
    }
  });

  it.each(DEMO_IDS)('AC-COMMON-2 %s has no overlap and nothing cut off in any still', (id) => {
    const project = demo(id);
    // Interim stills are stills too; the check itself passes over them.
    const allKey = { ...project, story: { ...project.story, snapshots: project.story.snapshots.map((still) => ({ ...still, kind: 'key' as const })) } };
    expect(crowdedSnapshots(allKey)).toEqual([]);
  });

  it.each(DEMO_IDS)('AC-COMMON-3 %s has no element that crosses another during a move', (id) => {
    const project = demo(id);
    expect(motionIssues(project).map((issue) => describeMotionIssue(project, issue))).toEqual([]);
  });

  it.each(DEMO_IDS)('AC-COMMON-4 %s has no silence over 2.5 s', (id) => {
    expect(SILENCE_LIMIT_SECONDS).toBe(2.5);
    expect(silences(demo(id))).toEqual([]);
  });

  it.each(DEMO_IDS)('AC-COMMON-5 %s has typed every text and counted every number by the end of each key snapshot', (id) => {
    const project = demo(id);
    const keys = new Set(project.story.snapshots.filter(({ kind }) => kind !== 'interim').map((still) => still.id));
    const ends = resolveTimeline(project).segments.flatMap((segment) => (segment.kind === 'hold' && keys.has(segment.snapshotId) ? [segment.startSeconds + segment.durationSeconds] : []));
    expect(ends.length).toBeGreaterThanOrEqual(keys.size);
    for (const seconds of ends) {
      // The end of a hold is the start of the next move, so look also just before it.
      for (const at of [seconds - 1e-6, seconds]) {
        // At the very end, a number that the move brings in is already there, at 0 and hidden.
        const counts = ({ visible }: { visible: boolean }): boolean => visible || at < seconds;
        expect(stateAt(project, at).elements.filter((element) => counts(element) && ((element.letters ?? 1) < 1 || (element.counted ?? 1) < 1))).toEqual([]);
      }
    }
  });

  it.each(DEMO_IDS)('AC-COMMON-6 %s gives the same picture at the same time, in any order and when compiled again', (id) => {
    const project = demo(id);
    // Ten pictures a second, as each is written out twice, with up to 100 elements.
    const times = wholeStory(project).filter((_, index) => index % 6 === 0);
    const forwards = times.map((seconds) => JSON.stringify(stateAt(project, seconds)));
    const again = compileScript(JSON.parse(JSON.stringify(DEMO_SCRIPTS[id])));
    const backwards = [...times].reverse().map((seconds) => JSON.stringify(stateAt(again, seconds))).reverse();
    expect(backwards).toEqual(forwards);
  });
});
