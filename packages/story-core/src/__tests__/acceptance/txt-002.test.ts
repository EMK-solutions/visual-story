import { describe, expect, it } from 'vitest';
import {
  compileStoryboardSpec,
  crowdedSnapshots,
  generateSpecFromNarration,
  parseStoryboardSpec,
  projectDuration,
  resolveTimeline,
  segmentIdsOf,
  splitSegments,
  stateAt,
  storyLines,
  validateProject,
  type NarrationDraft,
  type Project,
} from '../../index';
import { NARRATION_ANSWERS, chatOf, withSay } from '../narration-answers';
import { wholeStory } from './maps-helpers';

/** The story drafted from a script, compiled from the spec text that would be saved. */
async function drafted(text: string, answer: NarrationDraft): Promise<Project> {
  const result = await generateSpecFromNarration({ text, seconds: null, guide: 'The guide.', chat: chatOf(answer).chat });
  expect(result.issues).toEqual([]);
  const compiled = compileStoryboardSpec(parseStoryboardSpec(result.text ?? '').spec);
  if (!compiled.ok) throw new Error(compiled.issues.join('\n'));
  return compiled.project;
}

/** What is spoken, without the silent steps. */
const spokenIn = (project: Project): string[] => storyLines(project).map(({ text }) => text).filter((text) => text !== '');

/** The spoken lines with the white space of the script between them. */
function rebuilt(text: string, project: Project): string {
  const spoken = spokenIn(project);
  const segments = splitSegments(text);
  expect(spoken).toHaveLength(segments.length);
  return segments.map(({ before }, index) => before + spoken[index]).join('');
}

describe('US-TXT-002: a script becomes a story', () => {
  it.each(NARRATION_ANSWERS)('AC-TXT-002-1 $id is spoken character by character', async ({ text, answer }) => {
    expect(rebuilt(text, await drafted(text, answer))).toBe(text.trimEnd());
  });

  it.each(NARRATION_ANSWERS)('AC-TXT-002-1 $id keeps double spaces and paragraphs', async ({ text, answer }) => {
    const spaced = text.trimEnd().replace(/ /g, '  ').replace(/\n+/g, '\n\n');
    expect(spaced).toContain('  ');
    expect(spaced).toContain('\n\n');
    expect(rebuilt(spaced, await drafted(spaced, answer))).toBe(spaced);
  });

  it.each(NARRATION_ANSWERS)('AC-TXT-002-2 $id has every segment in exactly one beat, in order', async ({ text, segments, answer }) => {
    const { story, speech } = await drafted(text, answer);
    const textOf = new Map(speech.segments.map((segment) => [segment.id, segment.text]));
    const ids = story.sceneIds.flatMap((id) => story.scenes[id]!.beats).flatMap(segmentIdsOf);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.map((id) => textOf.get(id)).filter((said) => said !== '')).toEqual(segments);
  });

  describe.each(NARRATION_ANSWERS)('AC-TXT-002-2 $id refuses an answer', ({ text, segments, answer }) => {
    const count = segments.length;
    const swapped = (number: number): number => (number === 2 ? 3 : number === 3 ? 2 : number);

    it.each<[string, (number: number) => number[], string]>([
      ['with a number missing', (number) => (number === 2 ? [] : [number]), 'segment 2 is in no key snapshot'],
      ['with a number twice', (number) => (number === 2 ? [2, 2] : [number]), 'segment 2 is twice in'],
      ['with an unknown number', (number) => (number === count ? [count, count + 1] : [number]), `there is no segment ${count + 1}`],
      ['with numbers out of order', (number) => [swapped(number)], 'segment 2 comes after segment 3'],
    ])('%s, three times in a row', async (_name, change, issue) => {
      const wrong = withSay(answer, (say) => say.map((numbers) => numbers.flatMap(change)).filter((numbers) => numbers.length > 0));
      const result = await generateSpecFromNarration({ text, seconds: null, guide: 'The guide.', chat: chatOf(wrong).chat });
      expect(result).toMatchObject({ ok: false, attempts: 3, text: null });
      expect(result.issues.join('\n')).toContain(issue);
    });
  });

  it.each(NARRATION_ANSWERS)('AC-TXT-002-3 $id compiles and plays to the end', async ({ text, segments, answer }) => {
    const project = await drafted(text, answer);
    expect(validateProject(project).ok).toBe(true);
    expect(spokenIn(project)).toEqual(segments);
    const last = resolveTimeline(project).segments.flatMap((segment) => (segment.kind === 'hold' && segment.durationSeconds > 0 ? [segment] : [])).at(-1)!;
    expect(last.startSeconds + last.durationSeconds).toBeCloseTo(projectDuration(project), 6);
    for (const seconds of wholeStory(project)) {
      const { camera, elements } = stateAt(project, seconds);
      const numbers = [camera.x, camera.y, camera.width, camera.height, ...elements.flatMap(({ x, y, width, height, opacity }) => [x, y, width, height, opacity])];
      expect(numbers.every(Number.isFinite), `at ${seconds} s`).toBe(true);
      expect(elements.some(({ visible, opacity }) => visible && opacity > 0), `something shows at ${seconds} s`).toBe(true);
    }
  });

  it.each(NARRATION_ANSWERS)('AC-TXT-002-3 $id has no overlap and nothing cut off in any still', async ({ text, answer }) => {
    const project = await drafted(text, answer);
    const allKey = { ...project, story: { ...project.story, snapshots: project.story.snapshots.map((still) => ({ ...still, kind: 'key' as const })) } };
    expect(crowdedSnapshots(allKey)).toEqual([]);
  });

  it('AC-TXT-002-2 script-warehouse starts a scene in the middle of the sentence of segments 4 to 6', () => {
    const warehouse = NARRATION_ANSWERS.find(({ id }) => id === 'script-warehouse')!;
    const perScene = warehouse.answer.scenes.map(({ snapshots }) => snapshots.flatMap(({ say }) => say.flat()));
    expect(perScene[0]!.at(-1)).toBe(4);
    expect(perScene[1]![0]).toBe(5);
  });
});
