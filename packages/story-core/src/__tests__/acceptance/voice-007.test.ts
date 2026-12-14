import { describe, expect, it } from 'vitest';
import { captionAt, compileScript, projectDuration, stateAt } from '../../index';
import type { Project } from '../../types';
import { DEMO_SCRIPTS, demo, linesOf } from './demo-scripts';
import { moments } from './maps-helpers';
import { STEP_SECONDS, arrivalsIn, blockOfLine, lineEnd, lineStart, saidIn, voiced, wordsOf, type Voiced } from './voice-helpers';

const said = saidIn('voice-across-scenes');
const SEGMENTS = linesOf('uc-voice-007');
const voice = voiced(said, demo('uc-voice-007'));

const cameraAt = (of: Project, seconds: number): string => JSON.stringify(stateAt(of, seconds).camera);

/** The first moment at which the camera is no longer as it was at `from`. */
function cameraStarts(of: Project, from: number): number {
  const before = cameraAt(of, from);
  for (let step = 1; from + step * STEP_SECONDS <= projectDuration(of); step += 1) if (cameraAt(of, from + step * STEP_SECONDS) !== before) return from + step * STEP_SECONDS;
  throw new Error('The camera does not move');
}

/** The start of each speech segment, by its number, as the voice of the story has it. */
function segmentStart({ project, lines }: Voiced, segment: number): number {
  const { beatId } = lines[segment - 1]!;
  const beat = project.voice!.beats.find((each) => each.beatId === beatId)!;
  return [beat, ...(beat.more ?? [])][lines.filter((line) => line.beatId === beatId).findIndex(({ number }) => number === segment)]!.startSeconds;
}

const expectOnItsWord = (seconds: number, segment: number): void => {
  const lead = lineStart(said, segment) - seconds;
  expect(lead, `segment ${segment}`).toBeGreaterThanOrEqual(0);
  expect(lead, `segment ${segment}`).toBeLessThanOrEqual(0.3);
};

describe('UC-VOICE-007: one sentence runs from one scene into the next, voice-across-scenes', () => {
  it('AC-VOICE-007-1 starts the camera with segment 5, in the middle of a sentence', () => {
    expect(SEGMENTS[4]).toMatch(/^[a-z]/);
    expect(SEGMENTS[3]).toMatch(/,$/);
    expectOnItsWord(cameraStarts(voice.project, lineStart(said, 4)), 5);
  });

  it('AC-VOICE-007-2 gives each segment around the move its own time, and shows all its words', () => {
    for (const segment of [4, 5, 6]) {
      expectOnItsWord(segmentStart(voice, segment), segment);
      for (const word of wordsOf(said, segment)) {
        const caption = captionAt(voice.project, (word.startSeconds + word.endSeconds) / 2);
        expect(caption?.words[caption.current!], `"${word.text}"`).toBe(word.text);
        expect(SEGMENTS[segment - 1]).toContain(caption!.words.join(' '));
      }
    }
  });

  it('AC-VOICE-007-3 variant: two segments during one camera move, the new picture with the segment after them', () => {
    const { scenes, ...rest } = DEMO_SCRIPTS['uc-voice-007'];
    const [first, row] = scenes[0]!.steps;
    const [zoom, last] = scenes[1]!.steps;
    const variant = voiced(
      said,
      compileScript({
        ...rest,
        scenes: [
          { ...scenes[0], steps: [first, { ...row, lines: [SEGMENTS[2]] }] },
          { ...scenes[1], steps: [{ ...zoom, line: `${SEGMENTS[3]}\n${SEGMENTS[4]}` }, last] },
        ],
      }),
    );
    expect(variant.lines.map(({ text }) => text)).toEqual(SEGMENTS);
    const { project } = variant;

    expectOnItsWord(cameraStarts(project, lineStart(said, 3) + (lineEnd(said, 3) - lineStart(said, 3)) / 2), 4);
    const next = blockOfLine(variant, 6).startSeconds;
    expectOnItsWord(next, 6);
    const arrived = cameraAt(project, lineStart(said, 5));
    for (const seconds of moments(lineStart(said, 5), next)) expect(cameraAt(project, seconds), `at ${seconds} s`).toBe(arrived);
    const { starts } = arrivalsIn(project, ['order'], 0, projectDuration(project)).order!;
    expect(starts).toBeGreaterThanOrEqual(next);
    expect(starts).toBeLessThan(lineEnd(said, 6));
  });
});
