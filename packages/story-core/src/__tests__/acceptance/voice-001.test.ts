import { describe, expect, it } from 'vitest';
import { alignWords, nextStop, previousStop, resolveTimeline, stateAt, stopTime, storylineOutline } from '../../index';
import { VOICE_SETS } from '../../fixtures/data-sets/voice';
import type { Project } from '../../types';
import { withoutVoice } from '../../voice/project-voice';
import { moments } from './maps-helpers';
import { LINES, blockOfLine, blocksOf, lineEnd, lineStart, movedFrom, movesEnd, recordingLength, saidIn, silentPicture, story, voiced, withSentenceBefore, without, type Said, type Voiced } from './voice-helpers';

const LINE_NUMBERS = LINES.map((_, index) => index + 1);
const ROUNDING = 1e-6;

/** The move of a line starts 0 to 0.3 s before its first word. */
function expectOnItsWord(voice: Voiced, said: readonly Said[], line: number): void {
  const lead = lineStart(said, line) - blockOfLine(voice, line).startSeconds;
  expect(lead, `line ${line}`).toBeGreaterThanOrEqual(-ROUNDING);
  expect(lead, `line ${line}`).toBeLessThanOrEqual(0.3);
}

const pictureAt = (project: Project, seconds: number) => {
  const { elements, camera } = stateAt(project, seconds);
  return { elements, camera };
};

/** The picture stands still from `from` until just before `to`. */
function expectStill(project: Project, from: number, to: number): void {
  const first = JSON.stringify(pictureAt(project, from));
  for (const seconds of moments(from, to).filter((time) => time < to)) expect(JSON.stringify(pictureAt(project, seconds)), `at ${seconds} s`).toBe(first);
}

function expectLinesDrawn(project: Project, seconds: number): void {
  const connectors = new Set(project.story.elements.flatMap(({ id, content }) => (content.kind === 'connector' ? [id] : [])));
  const lines = stateAt(project, seconds).elements.filter(({ elementId }) => connectors.has(elementId));
  expect(lines).toHaveLength(6);
  for (const { draw, opacity } of lines) expect([draw, opacity]).toEqual([1, 1]);
}

describe.each(VOICE_SETS)('UC-VOICE-001: pictures follow the voice, %s', (setId) => {
  const said = saidIn(setId);
  const voice = voiced(said);
  const { project } = voice;

  it('AC-VOICE-001-1 finds every line, and matches every word to its line', () => {
    expect(voice.lines.map(({ number, status }) => [number, status])).toEqual(LINE_NUMBERS.map((number) => [number, 'found']));
    expect(alignWords(LINES, said).lineOfWord.map((line) => (line === null ? null : line + 1))).toEqual(said.map(({ line }) => line));
    expect(said.find(({ text }) => text === 'Analyse')?.line).toBe(6);
  });

  it('AC-VOICE-001-2 starts the move of each line from 2 to 12 with the line', () => {
    for (const line of LINE_NUMBERS.slice(1)) {
      const { moves, startSeconds } = blockOfLine(voice, line);
      expect(moves[0]?.startSeconds).toBeCloseTo(startSeconds, 9);
      expectOnItsWord(voice, said, line);
    }
  });

  it('AC-VOICE-001-3 ends every move before the next one starts', () => {
    const blocks = blocksOf(voice);
    expect(blocks).toHaveLength(LINES.length + 2);
    blocks.slice(1).forEach((block, index) => expect(movesEnd(blocks[index]!)).toBeLessThan(block.startSeconds));
    expect(movesEnd(blocks.at(-1)!)).toBeLessThan(recordingLength(said));
  });

  it('AC-VOICE-001-4 runs the lines to the icons in the pause after line 11', () => {
    const picture = silentPicture(voice);
    const delay = picture.startSeconds - lineEnd(said, 11);
    expect(delay).toBeGreaterThanOrEqual(-ROUNDING);
    expect(delay).toBeLessThanOrEqual(0.5);
    expect(movesEnd(picture)).toBeLessThan(blockOfLine(voice, 12).startSeconds);
    expectLinesDrawn(project, movesEnd(picture) + ROUNDING);
  });

  it('AC-VOICE-001-6 is as long as the recording', () => {
    expect(Math.abs(resolveTimeline(project).durationSeconds - recordingLength(said))).toBeLessThanOrEqual(0.05);
  });

  it('AC-VOICE-001-8 is the story as it was when the voice is removed', () => {
    expect(resolveTimeline(withoutVoice(project))).toEqual(resolveTimeline(story));
  });

  it.each(LINE_NUMBERS)('AC-VOICE-001-9 variant: line %i is not spoken', (missing) => {
    const rest = without(said, missing);
    const variant = voiced(rest);
    expect(variant.lines.filter(({ status }) => status !== 'found')).toEqual([expect.objectContaining({ number: missing, status: 'missing' })]);
    for (const line of LINE_NUMBERS.filter((number) => number !== missing)) expectOnItsWord(variant, rest, line);
    const { startSeconds } = blockOfLine(variant, missing);
    const before = missing > 1 ? blockOfLine(variant, missing - 1).startSeconds : 0;
    const after = missing < LINES.length ? blockOfLine(variant, missing + 1).startSeconds : recordingLength(rest);
    expect(startSeconds).toBeGreaterThanOrEqual(before);
    expect(startSeconds).toBeLessThan(after);
  });

  it('AC-VOICE-001-10 variant: a sentence that is not in the story is spoken between two lines', () => {
    for (const line of LINE_NUMBERS.slice(1)) {
      const more = withSentenceBefore(said, line, 'And then I thought it worked but it was not as easy as that.');
      const variant = voiced(more);
      expect(variant.lines.every(({ status }) => status === 'found')).toBe(true);
      for (const each of LINE_NUMBERS.slice(1)) expectOnItsWord(variant, more, each);
    }
  });

  it('AC-VOICE-001-15 variant: no pause after line 11', () => {
    const pause = lineStart(said, 12) - lineEnd(said, 11);
    const quick = movedFrom(said, 12, 0.1 - pause);
    const variant = voiced(quick);
    const picture = silentPicture(variant);
    expect(picture.startSeconds).toBeGreaterThan(movesEnd(blockOfLine(variant, 11)));
    expect(picture.hold.durationSeconds).toBeGreaterThan(0);
    expect(movesEnd(picture)).toBeLessThan(blockOfLine(variant, 12).startSeconds);
    expectLinesDrawn(variant.project, movesEnd(picture) + ROUNDING);
    for (const line of [11, 12]) expectOnItsWord(variant, quick, line);
  });

  it('steps over line 11 to the picture without words only when there is no pause between them', () => {
    const line11 = blockOfLine(voice, 11).beatId;
    const usual = storylineOutline(project).stops.map((stop) => stop.beatId);
    expect(usual).toContain(line11);

    const quick = movedFrom(said, 12, 0.1 - (lineStart(said, 12) - lineEnd(said, 11)));
    const variant = voiced(quick);
    const outline = storylineOutline(variant.project);
    expect(outline.stops.map((stop) => stop.beatId)).toEqual(usual.filter((beatId) => beatId !== line11));

    const stopOf = (beatId: string) => outline.stops.find((stop) => stop.beatId === beatId)!;
    const [line10, silent, line12] = [blockOfLine(variant, 10).beatId, silentPicture(variant).beatId, blockOfLine(variant, 12).beatId].map(stopOf);
    expect(nextStop(outline, stopTime(line10!))).toBe(silent);
    expect(nextStop(outline, stopTime(silent!))).toBe(line12);
    expect(previousStop(outline, stopTime(line12!))).toBe(silent);
    expect(previousStop(outline, stopTime(silent!))).toBe(line10);
    // It rests on the still, and not before the last word began.
    expect(stopTime(silent!)).toBeGreaterThan(movesEnd(silentPicture(variant)));
    expect(stopTime(silent!)).toBeGreaterThan(said.filter((word) => word.line === 11).at(-1)!.startSeconds);
  });
});

describe('UC-VOICE-001: two voices on one story', () => {
  it('AC-VOICE-001-5 keeps the picture still in the pauses of voice-pauses', () => {
    const said = saidIn('voice-pauses');
    const { project } = voiced(said);
    expect(lineStart(said, 1)).toBe(2);
    expectStill(project, 0, lineStart(said, 1));
    expect(lineStart(said, 7) - lineEnd(said, 6)).toBeGreaterThan(3.5);
    expectStill(project, lineEnd(said, 6), lineEnd(said, 6) + 3.5);
  });

  it('AC-VOICE-001-7 shows the same pictures in the same order, at other times', () => {
    const [first, ...others] = VOICE_SETS.map((setId) => voiced(saidIn(setId)).project);
    const holdsOf = (project: Project) => resolveTimeline(project).segments.filter((segment) => segment.kind === 'hold');
    const stillsOf = (project: Project) => holdsOf(project).map((hold) => [hold.beatId, pictureAt(project, Math.max(hold.startSeconds, hold.startSeconds + hold.durationSeconds - ROUNDING))]);
    for (const other of others) {
      expect(other.story.snapshots).toEqual(first!.story.snapshots);
      expect(stillsOf(other)).toEqual(stillsOf(first!));
      expect(holdsOf(other).map((hold) => hold.startSeconds)).not.toEqual(holdsOf(first!).map((hold) => hold.startSeconds));
    }
  });
});
