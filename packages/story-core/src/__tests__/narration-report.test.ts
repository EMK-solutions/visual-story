import { describe, expect, it } from 'vitest';
import { compileStoryboardSpec, generateSpecFromNarration, narrationReport, splitSegments, spokenSeconds, type NarrationReport, type Project, type StoryboardSpec } from '../index';
import { NARRATION_ANSWERS, chatOf, type NarrationAnswer } from './narration-answers';

function compiled(spec: StoryboardSpec): Project {
  const result = compileStoryboardSpec(spec);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.project;
}

async function draftedSpec({ text, answer }: NarrationAnswer): Promise<StoryboardSpec> {
  const { spec } = await generateSpecFromNarration({ text, seconds: null, guide: 'The guide.', chat: chatOf(answer).chat });
  if (!spec) throw new Error('no spec');
  return spec;
}

const answerOf = (id: string): NarrationAnswer => {
  const found = NARRATION_ANSWERS.find((each) => each.id === id);
  if (!found) throw new Error(id);
  return found;
};
/** One second per segment, so that a list lasts as many seconds as it has segments. */
const evenly = (text: string): number[] => splitSegments(text).map(() => 1);

async function reportOf(id: string, seconds?: readonly number[]): Promise<NarrationReport> {
  const script = answerOf(id);
  const spec = await draftedSpec(script);
  return narrationReport(script.text, spec, compiled(spec), seconds ?? evenly(script.text));
}

describe('narrationReport', () => {
  // Counted by hand in `narration-answers.ts`: an interim frame is a list that is not the last one of its key snapshot.
  it.each([
    { id: 'script-media-library', segments: 11, scenes: 3, keyFrames: 5, interimFrames: 4 },
    { id: 'script-quarter-review', segments: 12, scenes: 4, keyFrames: 8, interimFrames: 1 },
    { id: 'script-first-weeks', segments: 11, scenes: 3, keyFrames: 7, interimFrames: 2 },
    { id: 'script-warehouse', segments: 14, scenes: 3, keyFrames: 8, interimFrames: 4 },
  ])('counts the frames of $id', async ({ id, ...counts }) => {
    expect(await reportOf(id)).toMatchObject({ ...counts, hasAllWords: true, overlaps: [], cutOffs: [], silences: [] });
  });

  it('names the list whose picture stays the longest, and the one that is over the soonest', async () => {
    const seconds = [4, 4, 4, 1, 4, 4, 4, 9, 4, 4, 4, 4];
    const report = await reportOf('script-quarter-review', seconds);
    expect(report.longestStill).toMatchObject({ where: '3.1', segments: [8, 9], seconds: 13 });
    expect(report.shortestStep).toMatchObject({ where: '2.2', segments: [4], seconds: 1 });
  });

  it('gives the first of several that last as long', async () => {
    const report = await reportOf('script-quarter-review');
    expect(report.longestStill?.segments).toEqual([6, 7]);
    expect(report.shortestStep?.segments).toEqual([1]);
  });

  it('tells the time hints', async () => {
    const report = await reportOf('script-quarter-review', [4, 4, 1, 4, 4, 4, 4, 8, 8, 4, 4, 4]);
    expect(report.hints).toEqual([
      '2.1: 3 new items appear in 1 s (segment 3); show fewer, or give them a list each',
      '3.1: the picture stands still for 16 s (segments 8 to 9); show something new in between, such as another key snapshot or a highlight',
    ]);
  });

  it('sees a changed word, and then gives no times', async () => {
    const script = answerOf('script-warehouse');
    const spec = await draftedSpec(script);
    const changed: StoryboardSpec = {
      ...spec,
      scenes: spec.scenes.map((scene) => ({ ...scene, snapshots: scene.snapshots.map((snapshot) => ({ ...snapshot, say: snapshot.say.map((line) => line.replace('two hours', 'three hours')) })) })),
    };
    const report = narrationReport(script.text, changed, compiled(changed), evenly(script.text));
    expect(report).toMatchObject({ hasAllWords: false, longestStill: null, shortestStep: null, hints: [], keyFrames: 8 });
  });

  it('sees that the story speaks other words than its spec', async () => {
    const script = answerOf('script-warehouse');
    const spec = await draftedSpec(script);
    const project = compiled(spec);
    const [first, ...rest] = project.speech.segments;
    const cut: Project = { ...project, speech: { ...project.speech, segments: [{ ...first!, text: 'Something else.' }, ...rest] } };
    expect(narrationReport(script.text, spec, cut, evenly(script.text)).hasAllWords).toBe(false);
  });

  it('lists an overlap and a part outside the view by the names of the items', async () => {
    const script = answerOf('script-quarter-review');
    const spec = await draftedSpec(script);
    const project = compiled(spec);
    const { elements, snapshots } = project.story;
    // 2.1, the three things that helped.
    const picture = snapshots.filter(({ kind }) => kind !== 'interim')[2];
    const ids = elements.filter((element) => element.parentId == null && (picture?.states[element.id]?.opacity ?? 0) > 0).map(({ id }) => id);
    const [first, second, third] = ids.map((id) => ({ id, state: picture?.states[id] }));
    if (!picture || !first?.state || !second?.state || !third?.state) throw new Error('not the picture this test needs');
    const states = {
      ...picture.states,
      [second.id]: { ...second.state, x: first.state.x, y: first.state.y },
      [third.id]: { ...third.state, x: project.frame.designWidth - third.state.width * 0.8 },
    };
    const crowded: Project = { ...project, story: { ...project.story, snapshots: snapshots.map((snapshot) => (snapshot === picture ? { ...snapshot, states } : snapshot)) } };
    const report = narrationReport(script.text, spec, crowded, spokenSeconds(splitSegments(script.text), null));
    expect(report.overlaps).toEqual([expect.stringMatching(/^2\.1: ".+" and ".+" overlap by \d+%$/)]);
    expect(report.cutOffs).toEqual([expect.stringMatching(/^2\.1: ".+" is 20% outside the view$/)]);
  });

  it('names the key snapshot before which nothing is said for long', async () => {
    const script = answerOf('script-quarter-review');
    const spec = await draftedSpec(script);
    const project = compiled(spec);
    // Into 1.2, and into the silent step on the way to 3.2.
    const slow: Project = { ...project, story: { ...project.story, transitions: project.story.transitions.map((move, index) => (index === 0 || index === 8 ? { ...move, durationSeconds: 4 } : move)) } };
    expect(narrationReport(script.text, spec, slow, evenly(script.text)).silences).toEqual([
      expect.stringMatching(/^1\.2: 4\.0 s without a word before it, at \d+\.\d s$/),
      expect.stringMatching(/^3\.2: \d\.\d s without a word before it, at \d+\.\d s$/),
    ]);
  });
});
