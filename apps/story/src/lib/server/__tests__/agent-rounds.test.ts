import { describe, expect, it, vi } from 'vitest';
import type { ChatMessage } from '@visual-flow/story-core';
import { retryNote } from '../agent-fields';
import { answerRounds, chatRounds, chatRoundsFrom, UNCHECKED_ANSWER, type Checked, type RoundReport } from '../agent-rounds';

/** An answer is "clean", "faulty" or "builds": faulty with a value. */
const check = (answer: string): Checked<string> => {
  if (answer === 'clean') return { value: 'clean value', faults: [] };
  if (answer === 'builds') return { value: 'built value', faults: [`fault of ${answer}`] };
  return { value: null, faults: [`fault of ${answer}`] };
};

const chatOf = (...answers: string[]) => {
  const chat = vi.fn<(messages: ChatMessage[]) => Promise<string>>();
  answers.forEach((answer) => chat.mockResolvedValueOnce(answer));
  return chat;
};

describe('chatRounds', () => {
  it('stops after a clean first answer', async () => {
    const chat = chatOf('clean');
    const rounds = await chatRounds(chat, 'S', 'U', check);
    expect(rounds.ok).toBe(true);
    expect(rounds.attempts).toHaveLength(1);
    expect(rounds.attempts[0]).toMatchObject({ answerChars: 5, faults: [] });
    expect(rounds.built).toEqual({ value: 'clean value', round: 1, answer: 'clean' });
    expect(chat.mock.calls[0]?.[0]).toEqual([
      { role: 'system', content: 'S' },
      { role: 'user', content: 'U' },
    ]);
  });

  it('asks again in the same chat with the retry note of each faulty answer', async () => {
    const chat = chatOf('first', 'second', 'clean');
    const rounds = await chatRounds(chat, 'S', 'U', check);
    expect(rounds.ok).toBe(true);
    expect(rounds.attempts).toHaveLength(3);
    expect(chat.mock.calls[2]?.[0]).toEqual([
      { role: 'system', content: 'S' },
      { role: 'user', content: 'U' },
      { role: 'assistant', content: 'first' },
      { role: 'user', content: retryNote(['fault of first']) },
      { role: 'assistant', content: 'second' },
      { role: 'user', content: retryNote(['fault of second']) },
    ]);
    expect(chat.mock.calls[1]?.[0]).toHaveLength(4);
  });

  it('keeps the last round that built a value, and is not ok after three faulty answers', async () => {
    const chat = chatOf('first', 'builds', 'third');
    const rounds = await chatRounds(chat, 'S', 'U', check);
    expect(rounds.ok).toBe(false);
    expect(chat).toHaveBeenCalledTimes(3);
    expect(rounds.built).toEqual({ value: 'built value', round: 2, answer: 'builds' });
    expect(rounds.answer).toBe('third');
  });

  /** `check`, which breaks at the answer "odd". */
  const breaking = (answer: string): Checked<string> => {
    if (answer === 'odd') throw new Error('broken check');
    return check(answer);
  };

  it('goes on after an answer whose check breaks, and keeps what was built before', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const chat = chatOf('odd', 'builds', 'odd');
    const rounds = await chatRounds(chat, 'S', 'U', breaking);
    expect(rounds.attempts.map(({ faults }) => faults)).toEqual([[UNCHECKED_ANSWER], ['fault of builds'], [UNCHECKED_ANSWER]]);
    expect(rounds).toMatchObject({ ok: false, built: { value: 'built value', round: 2 } });
    expect(chat.mock.calls[1]?.[0].at(-1)?.content).toBe(retryNote([UNCHECKED_ANSWER]));
    expect(JSON.stringify(rounds)).not.toContain('broken check');
    expect(log).toHaveBeenCalledTimes(2);
    expect(answerRounds(['odd'], breaking)).toMatchObject({ done: false, next: retryNote([UNCHECKED_ANSWER]) });
    log.mockRestore();
  });

  it('does not catch a chat that throws', async () => {
    await expect(chatRounds(vi.fn().mockRejectedValue(new Error('no model')), 'S', 'U', check)).rejects.toThrow('no model');
  });
});

describe('chatRoundsFrom', () => {
  const START: ChatMessage[] = [
    { role: 'system', content: 'S' },
    { role: 'user', content: 'U' },
    { role: 'assistant', content: 'A' },
    { role: 'user', content: 'Update' },
  ];

  it('sends the given messages first, then the answer and the retry note after a faulty one', async () => {
    const chat = chatOf('first', 'clean');
    const rounds = await chatRoundsFrom(chat, START, check);
    expect(rounds.ok).toBe(true);
    expect(chat.mock.calls[0]?.[0]).toEqual(START);
    expect(chat.mock.calls[1]?.[0]).toEqual([...START, { role: 'assistant', content: 'first' }, { role: 'user', content: retryNote(['fault of first']) }]);
  });

  it('never changes the messages given', async () => {
    const given = [...START];
    await chatRoundsFrom(chatOf('first', 'second', 'third'), given, check);
    expect(given).toEqual(START);
  });

  it.each([
    [1, { most: 1 }],
    [3, {}],
  ])('asks %i times at most with %o', async (count, options) => {
    const chat = chatOf('first', 'second', 'third', 'clean');
    const rounds = await chatRoundsFrom(chat, START, check, options);
    expect(chat).toHaveBeenCalledTimes(count);
    expect(rounds.attempts).toHaveLength(count);
    expect(rounds.ok).toBe(false);
  });
});

describe('onRound', () => {
  it('gets each report and its number, in order, before the next question is asked', async () => {
    const events: string[] = [];
    const answers = ['first', 'builds', 'clean'];
    const chat = async (messages: ChatMessage[]): Promise<string> => {
      const number = messages.filter((message) => message.role === 'assistant').length + 1;
      events.push(`question ${number}`);
      return answers[number - 1] ?? '';
    };
    const reports: RoundReport[] = [];
    const onRound = (report: RoundReport, round: number): void => {
      reports.push(report);
      events.push(`round ${round}`);
    };
    const rounds = await chatRoundsFrom(chat, [{ role: 'user', content: 'U' }], check, { onRound });
    expect(events).toEqual(['question 1', 'round 1', 'question 2', 'round 2', 'question 3', 'round 3']);
    expect(reports).toEqual(rounds.attempts);
    expect(reports.map((report) => report.faults.length)).toEqual([1, 1, 0]);
  });

  it('is told of a third answer with faults too', async () => {
    const onRound = vi.fn();
    await chatRoundsFrom(chatOf('first', 'second', 'third'), [{ role: 'user', content: 'U' }], check, { onRound });
    expect(onRound.mock.calls.map(([, round]) => round)).toEqual([1, 2, 3]);
  });
});

describe('answerRounds', () => {
  it('is not done after one faulty answer, and gives the note for the next round', () => {
    const rounds = answerRounds(['first'], check);
    expect(rounds.done).toBe(false);
    expect(rounds.ok).toBe(false);
    expect(rounds.next).toBe(retryNote(['fault of first']));
    expect(rounds.attempts[0]?.seconds).toBe(0);
  });

  it('is done after three answers, without a note', () => {
    const rounds = answerRounds(['first', 'builds', 'third'], check);
    expect(rounds.done).toBe(true);
    expect(rounds.ok).toBe(false);
    expect(rounds.next).toBeUndefined();
    expect(rounds.built?.round).toBe(2);
  });

  it('is done when the last answer is clean', () => {
    const rounds = answerRounds(['first', 'clean'], check);
    expect(rounds.done).toBe(true);
    expect(rounds.ok).toBe(true);
    expect(rounds.built).toEqual({ value: 'clean value', round: 2, answer: 'clean' });
  });
});

describe('the retry note of a caller', () => {
  const retry = (faults: readonly string[]): string => `Again: ${faults.join(', ')}`;

  it('stands in the second and third request of a chat', async () => {
    const chat = chatOf('first', 'second', 'third');
    await chatRoundsFrom(chat, [{ role: 'user', content: 'U' }], check, { retry });
    expect(chat.mock.calls[1]?.[0].at(-1)).toEqual({ role: 'user', content: 'Again: fault of first' });
    expect(chat.mock.calls[2]?.[0].at(-1)).toEqual({ role: 'user', content: 'Again: fault of second' });
  });

  it('is the next note of answers not done', () => {
    expect(answerRounds(['first'], check, { retry }).next).toBe('Again: fault of first');
  });

  it('is retryNote when undefined', async () => {
    const chat = chatOf('first', 'clean');
    await chatRoundsFrom(chat, [{ role: 'user', content: 'U' }], check, { retry: undefined });
    expect(chat.mock.calls[1]?.[0].at(-1)).toEqual({ role: 'user', content: retryNote(['fault of first']) });
    expect(answerRounds(['first'], check, { retry: undefined }).next).toBe(retryNote(['fault of first']));
  });
});

describe('an empty band', () => {
  const BAND = 'Picture "Open": the bottom 38% of the frame is empty. Move things down or make them larger.';

  it('alone costs no other answer, and stays with the round as advice', async () => {
    const chat = chatOf('band');
    const rounds = await chatRounds(chat, 'S', 'U', () => ({ value: 'v', faults: [BAND] }));
    expect(rounds.ok).toBe(true);
    expect(chat).toHaveBeenCalledTimes(1);
    expect(rounds.attempts[0]).toMatchObject({ faults: [], advice: [BAND] });
  });

  it('goes to the model along with a fault that has to be put right', async () => {
    const chat = chatOf('band and more', 'clean');
    await chatRounds(chat, 'S', 'U', (answer) => (answer === 'clean' ? check(answer) : { value: 'v', faults: ['A real fault.', BAND] }));
    const note = chat.mock.calls[1]?.[0].at(-1)?.content;
    expect(note).toContain('A real fault.');
    expect(note).toContain(BAND);
  });
});
