import { describe, expect, it } from 'vitest';
import { captionAt, compileScript, projectDuration, resolveTimeline, speechReader, stateAt, stopTime, storylineOutline, type StoryScript } from '../../index';
import type { Project } from '../../types';
import { withoutVoice } from '../../voice/project-voice';
import { DEMO_SCRIPTS, demo, linesOf, stepsOf } from './demo-scripts';
import { arrivalsIn, blockOfLine, expectNoChange, lineEnd, lineStart, saidIn, voiced, wordsOf } from './voice-helpers';

/** Just before a moment: the end of a hold is the start of the next move. */
const JUST_BEFORE = 1e-6;

const said = saidIn('voice-still-picture');
const SEGMENTS = linesOf('uc-voice-005');
const script = DEMO_SCRIPTS['uc-voice-005'];
const voice = voiced(said, demo('uc-voice-005'));
const { project } = voice;

type Step = StoryScript['scenes'][number]['steps'][number];
type Element = StoryScript['elements'][number];

/** Segments `from` to `to` as one line: one picture for all of them. */
const line = (from: number, to = from): string => SEGMENTS.slice(from - 1, to).join('\n');
const [, nextStep] = stepsOf('uc-voice-005') as [Step, Extract<Step, { verb: 'place' }>];
const HEADING = { items: ['heading'] };

/** Heading, then other steps, then the last picture of the demo with the segments from `last` on. */
const variantOf = (elements: readonly Element[], opening: string[], step: Step, last: number): Project =>
  compileScript({
    ...script,
    elements: [...script.elements, ...elements],
    scenes: [{ title: 'Variant', steps: [{ verb: 'place', picture: { title: HEADING }, lines: opening }, step, { ...nextStep, lines: [line(last, SEGMENTS.length)] }] }],
  });

// ---- When a segment is said ------------------------------------------------------

/** When each segment starts and ends, by its number from 1. */
interface Times {
  start: (segment: number) => number;
  end: (segment: number) => number;
}

const onVoice: Times = { start: (segment) => lineStart(said, segment), end: (segment) => lineEnd(said, segment) };

function onEstimate(of: Project): Times {
  const read = speechReader(of.speech);
  const spans = resolveTimeline(of).segments.flatMap((segment) => {
    if (segment.kind !== 'hold' || read(segment).every(({ text }) => text === '')) return [];
    const starts = [segment.startSeconds, ...(segment.moreStartSeconds ?? [])];
    return starts.map((start, index) => ({ start, end: starts[index + 1] ?? segment.startSeconds + segment.durationSeconds }));
  });
  return { start: (segment) => spans[segment - 1]!.start, end: (segment) => spans[segment - 1]!.end - JUST_BEFORE };
}

// ---- What the criteria ask for ---------------------------------------------------

/** These items show, and no others; all of them and their parts are whole. */
function expectComplete(of: Project, ids: readonly string[], seconds: number): void {
  const shown = stateAt(of, seconds).elements.filter(({ opacity }) => opacity > 0);
  const parts = new Set(of.story.elements.filter(({ parentId }) => parentId !== undefined).map(({ id }) => id));
  expect(shown.map(({ elementId }) => elementId).filter((id) => !parts.has(id)).sort()).toEqual([...ids].sort());
  for (const { elementId, opacity, letters = 1, counted = 1 } of shown) expect([elementId, opacity, letters, counted]).toEqual([elementId, 1, 1, 1]);
}

/** The caption is a part of the text of this segment. */
function expectCaptionOf(of: Project, segment: number, seconds: number): void {
  const caption = captionAt(of, seconds);
  expect(caption, `a caption at ${seconds} s`).not.toBeNull();
  expect(` ${SEGMENTS[segment - 1]} `, `at ${seconds} s`).toContain(` ${caption!.words.join(' ')} `);
}

describe('UC-VOICE-005: the speech goes on while the picture stays, voice-still-picture', () => {
  it('AC-VOICE-005-1 shows everything before the second segment starts, also the icon that is never named', () => {
    expect(SEGMENTS.join(' ')).not.toMatch(/growth|trend/i);
    expectComplete(project, ['heading', 'growth'], lineStart(said, 2) - JUST_BEFORE);
  });

  it('AC-VOICE-005-2 changes nothing from the second segment until the last one ends', () => {
    expectNoChange(project, lineStart(said, 2), lineEnd(said, 9));
  });

  it('AC-VOICE-005-3 starts the next picture 0 to 0.3 s before its first segment', () => {
    const { startSeconds } = blockOfLine(voice, 10);
    const lead = lineStart(said, 10) - startSeconds;
    expect(lead).toBeGreaterThanOrEqual(0);
    expect(lead).toBeLessThanOrEqual(0.3);
    expectNoChange(project, lineEnd(said, 9), startSeconds);
    expect(arrivalsIn(project, ['app'], startSeconds, projectDuration(project)).app!.starts).toBeLessThan(lineEnd(said, 10));
  });

  it('AC-VOICE-005-4 stops once for the picture, after its last word and before the next move', () => {
    const { scenes } = storylineOutline(project);
    const stops = scenes[0]!.beats.filter(({ isStop }) => isStop);
    expect(stops.map(({ beatId }) => beatId)).toEqual([blockOfLine(voice, 1).beatId]);
    expect(stopTime(stops[0]!)).toBeGreaterThanOrEqual(lineEnd(said, 9));
    expect(stopTime(stops[0]!)).toBeLessThan(blockOfLine(voice, 10).startSeconds);
  });

  it('AC-VOICE-005-5 shows the words of one segment only, with the word that is said', () => {
    for (const word of said) {
      const middle = (word.startSeconds + word.endSeconds) / 2;
      expectCaptionOf(project, word.line!, middle);
      const { words, current } = captionAt(project, middle)!;
      expect(words[current!]).toBe(word.text);
    }
  });

  describe('on estimated time', () => {
    const estimated = withoutVoice(project);
    const { start, end } = onEstimate(estimated);

    it('AC-VOICE-005-6 shows everything before the second segment starts', () => {
      expectComplete(estimated, ['heading', 'growth'], start(2) - JUST_BEFORE);
    });

    it('AC-VOICE-005-6 changes nothing from the second segment until the last one ends', () => {
      expectNoChange(estimated, start(2), end(9));
    });

    it('AC-VOICE-005-6 stops once for the picture, at the end of its last segment', () => {
      const stops = storylineOutline(estimated).scenes[0]!.beats.filter(({ isStop }) => isStop);
      expect(stops.map(({ beatId }) => beatId)).toEqual([blockOfLine(voice, 1).beatId]);
      expect(stopTime(stops[0]!)).toBeGreaterThan(end(9) - 0.1);
      expect(stopTime(stops[0]!)).toBeLessThanOrEqual(end(9));
    });

    it('AC-VOICE-005-6 shows the words of one segment only', () => {
      SEGMENTS.forEach((_, index) => {
        const [from, to] = [start(index + 1), end(index + 1)];
        for (let look = 0; look <= 20; look += 1) expectCaptionOf(estimated, index + 1, from + ((to - from) * look) / 20);
      });
    });
  });
});

describe('UC-VOICE-005: variants', () => {
  const typed: Element = { id: 'new', content: { kind: 'text', text: 'The biggest effect' } };
  const counted: Element = { id: 'new', content: { kind: 'stat', value: 20, suffix: '%', label: 'leave without paying' } };
  const body = { layout: 'center' as const, items: ['new'], size: 'large' as const };

  describe.each([
    ['typed text', 'letters', variantOf([typed], [line(1)], { verb: 'place', typing: true, picture: { title: HEADING, body }, lines: [line(2, 4)] }, 5)],
    ['counting number', 'counted', variantOf([counted], [line(1)], { verb: 'place', counting: true, picture: { title: HEADING, body }, lines: [line(2, 4)] }, 5)],
  ] as const)('%s', (_name, progress, story) => {
    it.each([
      ['with the voice', voiced(said, story).project, onVoice],
      ['on estimated time', story, onEstimate(story)],
    ] as const)('AC-VOICE-005-7 is complete before the second segment starts, %s', (_time, of, { start, end }) => {
      const progressAt = (seconds: number) => stateAt(of, seconds).elements.find(({ elementId }) => elementId === 'new')?.[progress] ?? 1;
      // It runs at the start of the line (a count is quick, about a second) and is done long before the next one.
      expect(progressAt(start(2) + 0.25)).toBeLessThan(1);
      expectComplete(of, ['heading', 'new'], start(3) - JUST_BEFORE);
      expectNoChange(of, start(3), end(4));
    });
  });

  it('AC-VOICE-005-8 brings items named in the first segment on their words', () => {
    const quick = saidIn('voice-quick-list');
    const { scenes, ...rest } = DEMO_SCRIPTS['uc-voice-003'];
    const [first, second, third] = scenes[0]!.steps;
    const of = voiced(quick, compileScript({ ...rest, scenes: [{ title: 'Variant', steps: [first, { ...second, lines: [`${second!.lines[0]}\n${third!.lines[0]}`] }] }] })).project;
    const cards = ['checkout', 'refunds', 'fraud', 'invoices'];
    const arrivals = arrivalsIn(of, cards, 0, projectDuration(of));
    for (const [id, text] of [['checkout', 'checkout,'], ['refunds', 'refund'], ['fraud', 'fraud,']] as const) {
      const lead = wordsOf(quick, 2).find((word) => word.text === text)!.startSeconds - arrivals[id]!.starts;
      expect(lead, id).toBeGreaterThanOrEqual(0);
      expect(lead, id).toBeLessThanOrEqual(0.3);
    }
    expectComplete(of, ['heading', ...cards], lineStart(quick, 3) - JUST_BEFORE);
    expectNoChange(of, lineStart(quick, 3), lineEnd(quick, 3));
  });

  it('AC-VOICE-005-9 does not wait for an item that the third segment names first', () => {
    const cards: Element[] = [
      { id: 'shops', content: { kind: 'card', variant: 'icon-top', icon: 'lucide:store', title: 'Shops' } },
      { id: 'support', content: { kind: 'card', variant: 'icon-top', icon: 'lucide:headphones', title: 'Support' } },
    ];
    const picture = { title: HEADING, body: { layout: 'row' as const, items: ['shops', 'support'] } };
    const of = voiced(said, variantOf(cards, [line(1, 5)], { verb: 'place', pace: 'quick', reveal: 'together', picture, lines: [line(6, 9)] }, 10)).project;
    expect(SEGMENTS.findIndex((text) => /support/i.test(text)) + 1).toBe(8);
    expect(of.voice!.beats.flatMap(({ cues = [] }) => cues)).toEqual([]);
    expectComplete(of, ['heading', 'shops', 'support'], lineStart(said, 7) - JUST_BEFORE);
    expectNoChange(of, lineStart(said, 7), lineEnd(said, 9));
  });
});
