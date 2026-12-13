import { z } from 'zod';

/** One spoken word with its times, in seconds from the start of the sound. */
export interface SpokenWord {
  text: string;
  startSeconds: number;
  endSeconds: number;
}

/** The words of a recording. `durationSeconds` is the length of the sound. */
export interface Transcript {
  words: SpokenWord[];
  durationSeconds: number;
}

const seconds = z.number().finite().min(0);

const spokenWordSchema = z.object({
  text: z.string().refine((text) => text.trim().length > 0, 'A word needs text'),
  startSeconds: seconds,
  endSeconds: seconds,
});

export const transcriptSchema: z.ZodType<Transcript> = z
  .object({
    words: z.array(spokenWordSchema),
    durationSeconds: seconds,
  })
  .superRefine((transcript, context) => {
    const { words, durationSeconds } = transcript;
    words.forEach((word, index) => {
      const issue = (message: string): void => {
        context.addIssue({ code: 'custom', message, path: ['words', index] });
      };
      if (word.endSeconds < word.startSeconds) issue('A word cannot end before it starts');
      const next = words[index + 1];
      if (next && next.startSeconds < word.startSeconds) issue('Word starts must not go down');
      if (next && word.endSeconds > next.startSeconds) issue('A word must end before the next one starts');
      if (!next && word.endSeconds > durationSeconds) issue('The last word must end within the sound');
    });
  });
