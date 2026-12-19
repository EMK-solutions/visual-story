import { describe, expect, it, vi } from 'vitest';
import type { ChatMessage } from '@visual-flow/story-core';
import { retryNote } from '../agent-fields';
import { answerRounds, chatRounds, chatRoundsFrom, type Checked } from '../agent-rounds';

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

  it('does not catch a check that throws', async () => {
    const chat = chatOf('first');
    await expect(
      chatRounds(chat, 'S', 'U', () => {
        throw new Error('broken check');
      }),
    ).rejects.toThrow('broken check');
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
