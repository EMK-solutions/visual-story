import { describe, expect, it, vi } from 'vitest';
import type { ChatMessage } from '@visual-flow/story-core';
import { answerRounds, chatRoundsFrom, type Checked } from '../agent-rounds';
import { currentIconName, isKnownIcon } from '../icons';
import { checkCorrected, correctionNote, NO_JSON } from '../storyboard-corrections';

type Json = Record<string, unknown>;
const element = (id: string, text = id): Json => ({ id, content: { kind: 'text', text } });
const story = (over: Json = {}): Json => ({
  keyVisuals: [],
  elements: [element('a', 'bad'), element('b')],
  snapshots: [{ id: 'p1' }, { id: 'p2' }],
  scenes: [{ id: 's', beats: [{ id: 'b1', snapshotId: 'p1' }, { id: 'b2', snapshotId: 'p2' }] }],
  ...over,
});

/** A story is faulty while one of its texts is "bad". */
const check = (answer: Json): Checked<Json> => {
  const bad = (answer.elements as { id: string; content: { text: string } }[]).filter(({ content }) => content.text === 'bad');
  return { value: answer, faults: bad.map(({ id }) => `"${id}" is bad.`) };
};
const checked = (text: string, before: string | null) => checkCorrected('key-frames', text, before, check);

describe('checkCorrected', () => {
  it('names the first answer as the story the next one corrects', () => {
    const first = checked(JSON.stringify(story()), null);
    expect(first.faults).toEqual(['"a" is bad.']);
    expect(JSON.parse(first.standing ?? '')).toEqual(story());
  });

  it('merges what a correction sends into the story so far', () => {
    const { value, faults, standing } = checked(JSON.stringify({ elements: [element('a', 'good')] }), JSON.stringify(story()));
    expect(faults).toEqual([]);
    expect(value).toEqual(story({ elements: [element('a', 'good'), element('b')] }));
    expect(JSON.parse(standing ?? '')).toEqual(value);
  });

  it('keeps the story so far when a correction cannot be read', () => {
    const before = JSON.stringify(story());
    expect(checked('no json', before)).toEqual({ value: null, faults: [NO_JSON], standing: before });
    expect(checked('no json', null)).toEqual({ value: null, faults: [NO_JSON] });
  });

  it('takes an answer that is whole all the same as it is, when it does better', () => {
    const before = JSON.stringify(story({ elements: [element('a', 'bad'), element('old', 'bad')] }));
    const whole = story({ elements: [element('a', 'good')] });
    expect(checked(JSON.stringify(whole), before)).toMatchObject({ faults: [], value: whole });
  });
});

describe('rounds with corrections', () => {
  const retry = (faults: readonly string[], standing: string | null): string => (standing === null ? 'whole again' : correctionNote('key-frames', faults));

  it('checks each correction against the story so far, over several rounds', async () => {
    const two = story({ elements: [element('a', 'bad'), element('b', 'bad')] });
    const answers = [two, { elements: [element('a', 'good')] }, { elements: [element('b', 'good')] }].map((answer) => JSON.stringify(answer));
    const chat = vi.fn<(messages: ChatMessage[]) => Promise<string>>();
    answers.forEach((answer) => chat.mockResolvedValueOnce(answer));
    const rounds = await chatRoundsFrom(chat, [{ role: 'user', content: 'U' }], checked, { retry });
    expect(rounds.ok).toBe(true);
    expect(rounds.attempts.map(({ faults }) => faults)).toEqual([['"a" is bad.', '"b" is bad.'], ['"b" is bad.'], []]);
    expect(rounds.built?.value.elements).toEqual([element('a', 'good'), element('b', 'good')]);
    expect(chat.mock.calls[1]?.[0].at(-1)?.content).toContain('only what you change');
    expect(answerRounds(answers, checked, { retry })).toMatchObject({ ok: true, done: true });
  });

  it('asks for the whole answer while none could be read', () => {
    expect(answerRounds(['no json'], checked, { retry }).next).toBe('whole again');
  });

  it('does not ask again for an empty band alone, and sends it along with a fault', () => {
    const band = 'Picture "One": the bottom 30% of the frame is empty. Move things down or make them larger.';
    const withBand = (faults: string[]) => (): Checked<string> => ({ value: 'v', faults: [...faults, band] });
    expect(answerRounds(['x'], withBand([]))).toMatchObject({ ok: true, done: true, attempts: [{ faults: [], advice: [band] }] });
    const asked = answerRounds(['x'], withBand(['A fault.']));
    expect(asked).toMatchObject({ ok: false, attempts: [{ faults: ['A fault.'], advice: [band] }] });
    expect(asked.next).toContain(band);
  });
});

describe('currentIconName', () => {
  it.each([
    ['lucide:filter', 'lucide:funnel'],
    ['lucide:alert-triangle', 'lucide:triangle-alert'],
    ['lucide:UserPlus', 'lucide:UserPlus'],
    ['lucide:user_plus', 'lucide:user-plus'],
    ['lucide:house', 'lucide:house'],
    ['lucide:no-such-thing', 'lucide:no-such-thing'],
    ['custom:shelf', 'custom:shelf'],
    ['{{icon}}', '{{icon}}'],
  ])('gives %s as %s', (written, name) => {
    expect(currentIconName(written)).toBe(name);
  });

  it('gives a name the player knows', () => {
    expect(isKnownIcon(currentIconName('lucide:filter'))).toBe(true);
  });
});
