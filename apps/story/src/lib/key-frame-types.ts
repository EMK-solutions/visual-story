import { z } from 'zod';
import type { ElementType, FrameArrangement, FrameRole, MoveIn, Project } from '@visual-flow/story-core';
import type { SectionId } from './sections';

/**
 * The key-frame gallery (plan: docs/product-modules/story/plans/key-frame-gallery/proposal.md):
 * every key snapshot of the stories we keep, with labels worked out by code, and the author's marks.
 * Shared by `/api/key-frames` and the page `/review/frames`.
 */

export const FRAME_VERDICTS = ['best', 'good', 'fix', 'bad'] as const;
export type FrameVerdict = (typeof FRAME_VERDICTS)[number];

/** Where a story comes from. */
export type FrameOrigin = 'demo' | 'by-hand' | 'spec-by-model' | 'free-by-model' | 'mixed-by-model';

/** A story the frames come from. `key` is unique: `demo:<id>`, `v2:<id>` or `gallery:<pattern>/<version>`. */
export interface FrameSource {
  key: string;
  kind: 'demo' | 'v2' | 'gallery';
  /** The story's name as people know it, with its version where there are several. */
  label: string;
  /** One of the six sections (lib/sections.ts), for every source. */
  section: SectionId;
  /** The group inside the section, with the section first: the player's `<section> / <group>` (`placeLabel`), `<section> / <pattern group> (gallery)`, or the section title alone for an untitled player group. */
  group: string;
  origin: FrameOrigin;
  /** The author marked this story best in the pattern gallery. */
  best: boolean;
}

/** One key snapshot of a source. `id` is `<source key>#<snapshot id>#<hash>`; the hash changes with the picture. */
export interface KeyFrame {
  id: string;
  sourceKey: string;
  snapshotId: string;
  hash: string;
  title: string;
  /** 0-based place among the source's key snapshots. */
  index: number;
  /** When the player stops on it. */
  timeSeconds: number;
  arrangement: FrameArrangement;
  count: number;
  /** `1` … `6`, `7+`. */
  countBucket: string;
  types: ElementType[];
  moveIn: MoveIn;
  role: FrameRole;
}

export interface KeyFrameList {
  sources: FrameSource[];
  frames: KeyFrame[];
  /** Sources that could not be built, with the reason. */
  problems: string[];
  /** The best marks could not be read, or a best story is not a source. */
  bestProblem: boolean;
}

export interface KeyFrameProjectAnswer {
  project: Project;
}

export const frameMarkSchema = z.object({
  sourceKey: z.string().min(1).max(200),
  snapshotId: z.string().min(1).max(200),
  /** The picture's hash when it was marked: a mark whose hash differs from the frame's is "changed since marked". */
  hash: z.string().min(1).max(40),
  verdict: z.enum(FRAME_VERDICTS),
  note: z.string().max(4000),
  at: z.string(),
});
export type FrameMark = z.infer<typeof frameMarkSchema>;

/** `apps/story/gallery/frame-marks.json`: at most one mark per source and snapshot. */
export const frameMarksFileSchema = z.object({ marks: z.array(frameMarkSchema) });
export type FrameMarksFile = z.infer<typeof frameMarksFileSchema>;

/** A change of one mark: a verdict and note, or `verdict: null` to take the mark away. */
export const frameMarkChangeSchema = z
  .object({
    sourceKey: z.string().min(1).max(200),
    snapshotId: z.string().min(1).max(200),
    hash: z.string().min(1).max(40),
    verdict: z.enum(FRAME_VERDICTS).nullable(),
    note: z.string().max(4000).default(''),
  })
  .strict();
export type FrameMarkChange = z.infer<typeof frameMarkChangeSchema>;

/** The families a page can group or filter by. */
export const FRAME_FAMILIES = ['arrangement', 'countBucket', 'types', 'moveIn', 'role', 'section', 'group', 'origin', 'mark'] as const;
export type FrameFamily = (typeof FRAME_FAMILIES)[number];

/** A frame's mark state: its verdict, `changed` when the picture changed since it was marked, or `unmarked`. */
export type FrameMarkState = FrameVerdict | 'changed' | 'unmarked';

export const markKey = (sourceKey: string, snapshotId: string): string => `${sourceKey}#${snapshotId}`;
