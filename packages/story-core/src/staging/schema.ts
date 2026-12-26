import { z } from 'zod';
import type { Project } from '../types';
import { isLandscape } from './boxes';
import type { Staging } from './types';

/** The stored staging of a snapshot (`Snapshot.staging`). Strict: a field of another kind is a mistake. */
export const stagingSchema: z.ZodType<Staging> = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('content') }),
  z.strictObject({ kind: z.literal('speaker') }),
  z.strictObject({ kind: z.literal('beside'), side: z.enum(['left', 'right']), share: z.literal([60, 70]).optional() }),
  z.strictObject({ kind: z.literal('stacked'), speaker: z.enum(['top', 'bottom']), share: z.literal([50, 60]).optional() }),
  z.strictObject({ kind: z.literal('over'), corner: z.enum(['bottom-left', 'bottom-right']) }),
]);

/** Stagings that do not fit the shape of the output, and a camera on a picture that the speaker fills. */
export function stagingIssues({ frame, story }: Project): string[] {
  return story.snapshots.flatMap(({ id, staging, camera }) => {
    const at = `snapshot "${id}"`;
    if (staging?.kind === 'beside' && !isLandscape(frame)) return [`${at}: staging "beside" is for 16:9 stories`];
    if (staging?.kind === 'stacked' && isLandscape(frame)) return [`${at}: staging "stacked" is for 9:16 stories`];
    if (staging?.kind === 'speaker' && camera !== undefined) return [`${at}: a "speaker" picture has no camera`];
    return [];
  });
}
