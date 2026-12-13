import { transcriptSchema, type Transcript } from '@visual-flow/story-core';
import { z } from 'zod';

/** What `<name>.voice.json` holds: the words with their times, and the story's lines they were made for. */
export interface VoiceRecord {
  service: string;
  /** The story's lines when the recording was made, '' for a beat without words. VS2.5 compares them to spot a changed story. */
  lines: string[];
  transcript: Transcript;
}

export const voiceRecordSchema: z.ZodType<VoiceRecord> = z.object({
  service: z.string().min(1),
  lines: z.array(z.string()),
  transcript: transcriptSchema,
});
