import { transcriptSchema, type Transcript } from '@visual-flow/story-core';
import { z } from 'zod';

/** What `<name>.voice.json` holds once the recording is transcribed: the words with their times, and the story's lines they were made for. */
export interface VoiceRecord {
  service: string;
  /** The story's lines when the recording was made, '' for a beat without words; an empty list when they are not known. VS2.5 compares them to spot a changed story. */
  lines: string[];
  transcript: Transcript;
}

/**
 * What the same file holds from the moment a recording is saved until it is transcribed:
 * the lines that were read. A story edited in between must not change them.
 */
export const voiceLinesSchema = z.object({ lines: z.array(z.string()) });

export const voiceRecordSchema: z.ZodType<VoiceRecord> = z.object({
  service: z.string().min(1),
  lines: z.array(z.string()),
  transcript: transcriptSchema,
});
