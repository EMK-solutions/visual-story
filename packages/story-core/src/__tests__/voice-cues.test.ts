import { describe, expect, it } from 'vitest';
import { voiceTranscript } from '../fixtures/data-sets/voice';
import { stopTime, storylineOutline } from '../outline';
import { resolveTimeline, stateAt } from '../timeline';
import type { Project, ProjectVoice, VoiceCue } from '../types';
import { validateProject } from '../validate';
import { matchVoice } from '../voice/match';
import type { SpokenWord } from '../voice/transcript';
import { HEADING, PAYMENTS, PAYMENT_CARDS, beatIds, headingStep, opacityAt, rowStep, scriptStory, spokenLine, withSegments, withVoice, withoutCues, type TestElement, type TestStep } from './voice-helpers';

const LINES = ['Payments come first this quarter.', 'The work covers checkout, refunds and fraud, and a few smaller topics.', 'Checkout gets the most time, because every customer sees it.'];
const CARDS = PAYMENT_CARDS.map(({ id }) => id);
const DEMO = scriptStory(PAYMENTS, [headingStep(LINES[0]), rowStep(LINES[1]), rowStep(LINES[2])]);
const QUICK = voiceTranscript('voice-quick-list').words;

/** The voice of a story, checked: it is valid, and the story stays as it was. */
function voiceFor(story: Project, words: SpokenWord[]): ProjectVoice {
  const before = JSON.stringify(story);
  const voice = matchVoice(story, { words, durationSeconds: words.at(-1)!.endSeconds + 1 })!.voice;
  expect(JSON.stringify(story)).toBe(before);
  expect(validateProject(withVoice(story, voice))).toMatchObject({ ok: true });
  return voice;
}
const cuesOf = (voice: ProjectVoice): VoiceCue[] => voice.beats.flatMap(({ cues = [] }) => cues);
/** Start and end per item, rounded to 0.01 s. */
const times = (voice: ProjectVoice) => Object.fromEntries(cuesOf(voice).map(({ elementId, startSeconds, endSeconds }) => [elementId, [startSeconds, endSeconds].map((seconds) => Math.round(seconds * 100) / 100)]));
/** For `toBeCloseTo`: at most 0.01 s apart. */
const CENTISECOND = 1.69;
const near = (...seconds: number[]) => seconds.map((each) => expect.closeTo(each, CENTISECOND));

function expectNoCues(story: Project, words: SpokenWord[]): void {
  const voice = voiceFor(story, words);
  for (const beat of voice.beats) expect(beat).not.toHaveProperty('cues');
  expect(resolveTimeline(withVoice(story, voice))).toEqual(resolveTimeline(withVoice(story, withoutCues(voice))));
}

/** The heading, then a line at 0.36 s per word that starts at 3 s. */
const twoLines = (line: string): SpokenWord[] => [...spokenLine(LINES[0], 0.4, 0.4), ...spokenLine(line, 3, 0.36)];
const storyWith = (line: string, step: TestStep = rowStep(line), elements: readonly TestElement[] = PAYMENTS): Project => scriptStory(elements, [headingStep(LINES[0]), step]);

describe('the four cards of the demo, named in one line', () => {
  it('arrive on their words, said 0.4 s apart, and the one that is not named with the end of the line', () => {
    expect(times(voiceFor(DEMO, QUICK))).toEqual({ checkout: near(3.78, 4.38), refunds: near(4.18, 4.78), fraud: near(4.58, 5.18), invoices: near(6.37, 6.97) });
  });

  it('are complete before the next line moves, when it follows without a pause', () => {
    const quick = QUICK.map((word) => (word.startSeconds < 7.4 ? word : { ...word, startSeconds: word.startSeconds - 0.5, endSeconds: word.endSeconds - 0.5 }));
    const voice = voiceFor(DEMO, quick);
    expect(times(voice).invoices).toEqual(near(6.37, 6.72));
    expect(voice.beats[2].startSeconds).toBeCloseTo(6.77, 9);
  });

  it('arrive with the next named one when their own word was not heard', () => {
    const voice = times(voiceFor(DEMO, QUICK.filter(({ text }) => text !== 'refund')));
    expect(voice.refunds).toEqual(voice.fraud);
    expect(voice.fraud).toEqual(near(4.58, 5.18));
  });

  it('come with the line when only one name was heard', () => {
    expectNoCues(DEMO, QUICK.filter(({ text }) => !['refund', 'fraud,'].includes(text)));
  });

  it('arrive faster when the last word is a name and the next line follows at once', () => {
    const line = 'The work covers checkout, refunds and fraud.';
    const story = scriptStory(PAYMENTS, [headingStep(LINES[0]), rowStep(line, ['checkout', 'refunds', 'fraud']), rowStep(LINES[2], ['checkout', 'refunds', 'fraud'])]);
    const words = [...spokenLine(LINES[0], 0.45, 0.25), ...spokenLine(line, 1.95, 0.25), ...spokenLine(LINES[2], 3.7, 0.25)];
    expect(words.find(({ text }) => text === 'fraud.')?.startSeconds).toBeCloseTo(3.45, 9);
    expect(times(voiceFor(story, words)).fraud).toEqual(near(3.2, 3.45));
  });

  it('wait for the old picture when the first word of the line is a name', () => {
    const line = 'Checkout, refunds and fraud get the most time.';
    const words = [...spokenLine(LINES[0], 0.3, 0.4), ...spokenLine(line, 2.8, 0.36)];
    expect(times(voiceFor(storyWith(line), words)).checkout[0]).toBeCloseTo(3.095, CENTISECOND);
    // With the normal pace there is nothing to wait for: 0.2 s before the word.
    const { pace: _pace, ...row } = rowStep(line);
    expect(times(voiceFor(storyWith(line, row), words)).checkout).toEqual(near(2.6, 3.2));
  });

  it('bring the line from a hub after them', () => {
    const line = LINES[1];
    const ring = scriptStory([{ id: 'hub', content: { kind: 'text', text: 'Work' } }, ...PAYMENT_CARDS], [
      { verb: 'place', picture: { body: { layout: 'center', items: ['hub'] } }, lines: [LINES[0]] },
      { verb: 'place', reveal: 'together', pace: 'quick', picture: { body: { layout: 'ring', main: 'hub', items: CARDS, connect: true } }, lines: [line] },
      { verb: 'place', picture: { body: { layout: 'ring', main: 'hub', items: CARDS, connect: true } }, lines: [LINES[2]] },
    ]);
    const project = withVoice(ring, voiceFor(ring, QUICK));
    const cues = cuesOf(project.voice!);
    expect(cues).toHaveLength(4);
    for (const { elementId, endSeconds } of cues) {
      const drawn = (seconds: number) => stateAt(project, seconds).elements.find((element) => element.elementId === `hub--${elementId}`)?.draw ?? 0;
      expect(drawn(endSeconds - 0.01), elementId).toBe(0);
      expect(drawn(endSeconds + 0.3), elementId).toBeCloseTo(1, 6);
    }
    expect(Math.max(...cues.map(({ endSeconds }) => endSeconds)) + 0.3).toBeLessThanOrEqual(project.voice!.beats[2].startSeconds - 0.05 + 1e-9);
  });
});

describe('the order of the cards', () => {
  it('is the order in which they are said', () => {
    const line = 'The work covers fraud, then checkout, then invoices.';
    const found = times(voiceFor(storyWith(line), twoLines(line)));
    expect(found.fraud[0]).toBeLessThan(found.checkout[0]);
    expect(found.checkout[0]).toBeLessThan(found.invoices[0]);
  });

  it('gives a card that is not named the time of the next named one', () => {
    const line = 'The work covers refunds and then invoices for all of us.';
    const found = times(voiceFor(storyWith(line), twoLines(line)));
    expect(found.checkout).toEqual(found.refunds);
    expect(found.fraud).toEqual(found.invoices);
    expect(found.refunds).not.toEqual(found.invoices);
  });

  it('keeps 0.1 s between names that are said before the cards can come', () => {
    const line = 'Checkout, refunds and fraud get the most time of all.';
    const words = [...spokenLine(LINES[0], 0.3, 0.4), ...spokenLine(line, 2.8, 0.1), ...spokenLine(LINES[2], 6, 0.4)];
    const found = times(voiceFor(scriptStory(PAYMENTS, [headingStep(LINES[0]), rowStep(line), rowStep(LINES[2])]), words));
    expect(found.refunds[0] - found.checkout[0]).toBeCloseTo(0.1, CENTISECOND);
    expect(found.fraud[0] - found.refunds[0]).toBeCloseTo(0.1, CENTISECOND);
    // Nothing is left of the line for the card that is not named, so it follows the last one.
    expect(found.invoices[0] - found.fraud[0]).toBeCloseTo(0.2, CENTISECOND);
  });
});

describe('a line that does not name two items of one kind', () => {
  const note: TestElement = { id: 'note', content: { kind: 'text', text: 'Budget' } };
  const mixed = (line: string): Project => storyWith(line, rowStep(line, ['checkout', 'refunds', 'note']), [HEADING, ...PAYMENT_CARDS, note]);

  it('has no cues without a name, with one, and with one of each kind', () => {
    for (const line of ['The work covers a few topics this quarter.', 'The work covers checkout and a few topics.']) expectNoCues(storyWith(line), twoLines(line));
    const line = 'The work covers checkout and the budget this time.';
    expectNoCues(mixed(line), twoLines(line));
  });

  it('brings items of another kind with the line', () => {
    const line = 'We have a budget for checkout and then also for refunds.';
    const story = mixed(line);
    const voice = voiceFor(story, twoLines(line));
    expect(cuesOf(voice).map(({ elementId }) => elementId)).toEqual(['checkout', 'refunds']);
    const [cued, plain] = [voice, withoutCues(voice)].map((each) => withVoice(story, each));
    for (let seconds = 2.5; seconds < 8; seconds += 0.05) expect(opacityAt(cued, 'note', seconds)).toBeCloseTo(opacityAt(plain, 'note', seconds), 9);
  });

  it('has no cues in the first picture of the story', () => {
    const line = 'The work covers checkout and refunds.';
    const story = scriptStory(PAYMENTS, [rowStep(line), headingStep(LINES[0])]);
    expectNoCues(story, [...spokenLine(line, 0.4, 0.4), ...spokenLine(LINES[0], 4, 0.4)]);
  });
});

describe('a stage that would be empty', () => {
  const line = 'For all of this quarter the work covers checkout, refunds and fraud.';
  const story = storyWith(line, { verb: 'place', pace: 'quick', reveal: 'together', picture: { body: { layout: 'row', items: CARDS } }, lines: [line] });
  const voice = voiceFor(story, twoLines(line));
  const project = withVoice(story, voice);

  it('gets the first card with the line, and the others on their words', () => {
    const [checkout, refunds] = ['checkout', 'refunds'].map((id) => cuesOf(voice).find(({ elementId }) => elementId === id)!);
    // "checkout" is said at 5.88 s, "refunds" at 6.24 s.
    expect(checkout.startSeconds).toBeLessThan(5);
    expect(refunds.startSeconds).toBeCloseTo(6.04, CENTISECOND);
  });

  it('always shows something from then on', () => {
    const from = cuesOf(voice)[0].startSeconds;
    for (let seconds = from + 1 / 60; seconds < voice.durationSeconds; seconds += 1 / 30) {
      expect(stateAt(project, seconds).elements.some(({ opacity }) => opacity > 0), `at ${seconds} s`).toBe(true);
    }
  });
});

describe('two kinds of items with the same names', () => {
  it('come together, each icon with its label', () => {
    const line = 'Here you see every photo and every video.';
    const pairs = ['photo', 'video'].flatMap((id): TestElement[] => [
      { id, content: { kind: 'icon', icon: `lucide:${id}` } },
      { id: `${id}-label`, content: { kind: 'text', text: id === 'photo' ? 'Photo' : 'Video' } },
    ]);
    const cued = times(voiceFor(storyWith(line, rowStep(line, pairs.map(({ id }) => id)), [HEADING, ...pairs]), twoLines(line)));
    expect(cued.photo).toEqual(near(4.24, 4.84));
    expect(cued.video).toEqual(near(5.32, 5.92));
    expect(cued['photo-label']).toEqual(cued.photo);
    expect(cued['video-label']).toEqual(cued.video);
  });
});

describe('a title that comes with the items', () => {
  const textOf = (id: string, words: string): TestElement => ({ id, content: { kind: 'text', text: words } });
  const line = 'This year the team wants to be faster and cheaper.';
  const GOALS = [textOf('goals', 'Our goals'), textOf('faster', 'Faster'), textOf('cheaper', 'Cheaper')];
  const step = (pace: 'quick' | 'steady'): TestStep => ({ verb: 'place', pace, reveal: 'together', picture: { title: { items: ['goals'] }, body: { layout: 'row', items: ['faster', 'cheaper'] } }, lines: [line] });

  it.each(['quick', 'steady'] as const)('does not wait, with the pace %s', (pace) => {
    const story = storyWith(line, step(pace), [HEADING, ...GOALS]);
    const words = twoLines(line);
    const voice = voiceFor(story, words);
    // Something shows, so the first item waits for its word too.
    expect(times(voice)).toEqual({ faster: near(5.32, 5.92), cheaper: near(6.04, 6.64) });
    const [cued, plain] = [voice, withoutCues(voice)].map((each) => withVoice(story, each));
    for (let seconds = 2.8; seconds < 5.3; seconds += 0.1) expect(opacityAt(cued, 'goals', seconds)).toBeCloseTo(opacityAt(plain, 'goals', seconds), 9);
    expect(opacityAt(cued, 'goals', 5.2)).toBeCloseTo(1, 9);
    expect(opacityAt(cued, 'faster', 5.2)).toBe(0);
  });
});

describe('a very short line whose items have connecting lines', () => {
  it('still holds the finished picture', () => {
    const items = ['refunds', 'fraud'];
    const ring = (line: string): TestStep => ({ verb: 'place', pace: 'quick', reveal: 'together', picture: { body: { layout: 'ring', main: 'hub', items, connect: true } }, lines: [line] });
    const hub: TestElement = { id: 'hub', content: { kind: 'text', text: 'Work' } };
    const story = scriptStory([hub, ...PAYMENT_CARDS], [{ verb: 'place', picture: { body: { layout: 'center', items: ['hub'] } }, lines: [LINES[0]] }, ring('Refunds, fraud.'), ring(LINES[2])]);
    const words = [...spokenLine(LINES[0], 0.45, 0.25), ...spokenLine('Refunds, fraud.', 1.7, 0.25), ...spokenLine(LINES[2], 2.2, 0.25)];
    const project = withVoice(story, voiceFor(story, words));
    expect(cuesOf(project.voice!)).toHaveLength(2);
    const { stops } = storylineOutline(project);
    expect(stops[1].durationSeconds).toBeGreaterThan(0.01);
    const { elements } = stateAt(project, stopTime(stops[1]));
    for (const id of items) {
      expect(elements.find(({ elementId }) => elementId === id)?.opacity).toBeCloseTo(1, 9);
      expect(elements.find(({ elementId }) => elementId === `hub--${id}`)?.draw ?? 1).toBeCloseTo(1, 9);
    }
  });
});

describe('a picture that stays for more speech segments', () => {
  const row = (first: string, ...more: string[]) => {
    const steps = scriptStory(PAYMENTS, [headingStep(LINES[0]), rowStep(first), rowStep(LINES[2])]);
    const [, stay] = beatIds(steps);
    return { story: withSegments(steps, stay, more), stay };
  };
  const heading = spokenLine(LINES[0], 0.4, 0.4);

  it('brings the items that its first segment names on their words, and the others before the second one', () => {
    const first = 'The work covers checkout and refunds.';
    const { story } = row(first, 'Fraud is a topic too.', 'Invoices can wait.');
    const voice = voiceFor(story, [...heading, ...spokenLine(first, 3, 0.36), ...spokenLine('Fraud is a topic too.', 5.2, 0.36), ...spokenLine('Invoices can wait.', 7.5, 0.36), ...spokenLine(LINES[2], 9.5, 0.36)]);
    const found = times(voice);
    // "checkout" is said at 4.08 s, "refunds" at 4.8 s.
    expect(found.checkout).toEqual(near(3.88, 4.48));
    expect(found.refunds[0]).toBeCloseTo(4.6, CENTISECOND);
    for (const id of ['refunds', 'fraud', 'invoices']) expect(found[id][1], id).toBeLessThanOrEqual(5.15);
    const project = withVoice(story, voice);
    for (const id of CARDS) expect(opacityAt(project, id, 5.2), id).toBeCloseTo(1, 9);
    const hold = resolveTimeline(project).segments.find((segment) => segment.kind === 'hold' && segment.moreStartSeconds !== undefined)!;
    expect(hold.startSeconds).toBeLessThanOrEqual(5.15 + 1e-9);
    expect(hold.startSeconds + hold.durationSeconds).toBeCloseTo(9.3, 9);
  });

  it('does not wait for a name that only a later segment says', () => {
    const first = 'The work covers checkout and some more.';
    const { story } = row(first, 'It is a long list.', 'Refunds and fraud come later.');
    expectNoCues(story, [...heading, ...spokenLine(first, 3, 0.36), ...spokenLine('It is a long list.', 6, 0.36), ...spokenLine('Refunds and fraud come later.', 8.5, 0.36), ...spokenLine(LINES[2], 11, 0.36)]);
  });

  it('draws the line to an item that waits before the second segment starts', () => {
    const line = 'The work covers checkout and refunds.';
    const items = ['checkout', 'refunds'];
    const ring = scriptStory([{ id: 'hub', content: { kind: 'text', text: 'Work' } }, ...PAYMENT_CARDS], [
      { verb: 'place', picture: { body: { layout: 'center', items: ['hub'] } }, lines: [LINES[0]] },
      { verb: 'place', reveal: 'together', pace: 'quick', picture: { body: { layout: 'ring', main: 'hub', items, connect: true } }, lines: [line] },
    ]);
    const story = withSegments(ring, beatIds(ring)[1], ['Both take some time.']);
    const project = withVoice(story, voiceFor(story, [...heading, ...spokenLine(line, 3, 0.36), ...spokenLine('Both take some time.', 5.2, 0.36)]));
    expect(cuesOf(project.voice!)).toHaveLength(2);
    const { elements } = stateAt(project, 5.2);
    for (const id of items) expect(elements.find(({ elementId }) => elementId === `hub--${id}`)?.draw ?? 1, id).toBeCloseTo(1, 9);
    // Nothing changes from then on.
    expect(stateAt(project, 7).elements).toEqual(elements);
  });
});
