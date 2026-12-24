import { z } from 'zod';
import { SPEECH_VOICES } from '@/lib/narration';
import { SCENE_ID, SCENE_LIMITS } from '@/lib/version-record';

/** A run that makes the voice of several scenes, as the server tells the page about it. Client-safe. */
export interface VoiceRunState {
  /** `Date.now()`. */
  startedAt: number;
  /** How many scenes it makes. */
  total: number;
  /** Scene ids, in the order they were finished. */
  done: string[];
  failed: { sceneId: string; message: string }[];
  /** 'stopping': no new scene starts, those under way are finished. */
  status: 'running' | 'stopping' | 'done';
  /** It waits for Google's limit. */
  isWaiting: boolean;
  /** Why it ended before all scenes were tried; null otherwise, also after *Stop*. */
  message: string | null;
}

export const voiceRunSchema: z.ZodType<VoiceRunState> = z.object({
  startedAt: z.number(),
  total: z.number().int().min(0),
  done: z.array(z.string()),
  failed: z.array(z.object({ sceneId: z.string(), message: z.string() })),
  status: z.enum(['running', 'stopping', 'done']),
  isWaiting: z.boolean(),
  message: z.string().nullable(),
});

/** What the page asks for: who reads, and which scenes. `recordingsMade`: of the voice the page shows; the run is refused when there is another one now. */
export const voiceRunAskSchema = z.strictObject({
  voice: z.enum(SPEECH_VOICES),
  sceneIds: z
    .array(z.string().regex(SCENE_ID))
    .min(1)
    .max(SCENE_LIMITS.scenes)
    .refine((ids) => new Set(ids).size === ids.length, 'Each scene once'),
  recordingsMade: z.number().int().min(0),
});
export type VoiceRunAsk = z.infer<typeof voiceRunAskSchema>;
