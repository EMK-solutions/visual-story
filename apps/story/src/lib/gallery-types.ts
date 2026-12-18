import { z } from 'zod';
import type { Project } from '@visual-flow/story-core';
import type { FrameSourceInput } from './frame-origins';
import type { GenerationInput } from './generation-input';
import { SECTION_IDS, type SectionId } from './sections';

/**
 * The pattern gallery (`apps/story/gallery/`, plan in
 * `docs/product-modules/story/plans/pattern-gallery/master-plan.md`): what the routes in
 * `app/api/gallery/` answer and accept, shared by the server and the page.
 */

export const GALLERY_STYLES = ['calm', 'guided', 'cinematic'] as const;
export type GalleryStyle = (typeof GALLERY_STYLES)[number];

export const VERDICTS = ['good', 'fix', 'bad'] as const;
export type Verdict = (typeof VERDICTS)[number];

const versionId = z.string().regex(/^[a-z][a-z0-9-]{0,31}$/);
const patternId = z.string().regex(/^GAL-[A-Z]+-\d{2}$/);

/** One version in `pattern.json`: a file in the pattern's folder, or the id of a demo story. */
export const galleryVersionSchema = z
  .object({
    id: versionId,
    label: z.string().min(1),
    style: z.enum(GALLERY_STYLES),
    file: z.string().regex(/^[a-z0-9][a-z0-9.-]*\.(spec\.md|script\.json|project\.json)$/).optional(),
    fixture: z.string().min(1).optional(),
    source: z.string().optional(),
    /** A model draft kept with this many faults of its checks (FA P6.2c). */
    faults: z.number().int().min(1).optional(),
    /** What it was made from (`lib/generation-input.ts`), a file beside it: `<version>.input.json`. */
    input: z.string().regex(/^[a-z0-9][a-z0-9.-]*\.input\.json$/).optional(),
    /** The prompt its model read: `<version>.prompt.json`. */
    prompt: z.string().regex(/^[a-z0-9][a-z0-9.-]*\.prompt\.json$/).optional(),
  })
  .refine((version) => (version.file === undefined) !== (version.fixture === undefined), { message: 'A version has a file or a fixture, not both' });

/** `apps/story/gallery/<group>/<pattern>/pattern.json`. */
export const galleryPatternSchema = z.object({
  id: patternId,
  title: z.string().min(1),
  group: z.string().min(1),
  /** Overrides the section of its group (lib/gallery-sections.ts). */
  section: z.enum(SECTION_IDS).optional(),
  phase: z.enum(['G0', 'G1', 'G2', 'G3', 'MX']),
  useCase: z.string().nullable(),
  about: z.string().optional(),
  /** The style the author expects, in a few words: given to the model that writes the story and to the judge. */
  style: z.string().max(400).optional(),
  words: z.string().regex(/^[a-z0-9-]+\.narration\.md$/),
  /** Empty for a use case written before any version of it is made. */
  versions: z.array(galleryVersionSchema),
});

export type GalleryVersionFile = z.infer<typeof galleryVersionSchema>;
export type GalleryPatternFile = z.infer<typeof galleryPatternSchema>;

export const markSchema = z.object({
  patternId,
  versionId,
  verdict: z.enum(VERDICTS),
  note: z.string().max(4000),
  /** ISO time of the last change. */
  at: z.string(),
});
export type Mark = z.infer<typeof markSchema>;

/** `apps/story/gallery/marks.json`: at most one mark per pattern and version, and the best version per pattern. */
export const marksFileSchema = z.object({
  marks: z.array(markSchema),
  best: z.record(z.string(), z.string()),
});
export type MarksFile = z.infer<typeof marksFileSchema>;

/** POST `/api/gallery/marks`: set or clear (`verdict: null`) one mark, or set or clear the best version of a pattern. */
export const markChangeSchema = z.union([
  z.object({ patternId, versionId, verdict: z.enum(VERDICTS).nullable(), note: z.string().max(4000).default('') }),
  z.object({ patternId, best: versionId.nullable() }),
]);
export type MarkChange = z.infer<typeof markChangeSchema>;

/** One version in the list: whether it compiles. */
export interface GalleryVersionSummary {
  id: string;
  label: string;
  style: GalleryStyle;
  source?: string;
  ok: boolean;
  /** Why it does not compile, when `ok` is false. */
  issues: string[];
  /** What it was made from; absent for a version made before records were kept. */
  input?: GenerationInput;
  /** Whether the prompt its model read is kept (GET `/api/gallery/prompt`). */
  hasPrompt?: boolean;
}

/** GET `/api/gallery`: `{ patterns: GalleryPatternSummary[]; marks: MarksFile }`. */
export interface GalleryPatternSummary {
  id: string;
  title: string;
  group: string;
  /** One of the six sections: the pattern's own, else its group's (patternSection). */
  section: SectionId;
  phase: GalleryPatternFile['phase'];
  useCase: string | null;
  about?: string;
  style?: string;
  /** The text of the words file. */
  words: string;
  versions: GalleryVersionSummary[];
}

export interface GalleryList {
  patterns: GalleryPatternSummary[];
  marks: MarksFile;
}

/** What one version shows beside its stills. */
export interface GalleryCounts {
  keyStills: number;
  seconds: number;
  /** Shares 0 to 1 of the changes that are not builds; null when there are none. */
  carryOrTransform: number | null;
  camera: number | null;
  replace: number | null;
  /** Key stills where one thing leads. */
  leads: number;
  medianFill: number;
  /** Overlaps and cut-offs in key stills. */
  pictureFaults: number;
  motionFaults: number;
  /** The words of the story, in order, are the words of the pattern. */
  wordsMatch: boolean;
}

/** GET `/api/gallery/version?pattern=<id>&version=<id>`: the compiled project and its counts. A version that does not compile answers 422 with `{ error, issues }`. */
export interface GalleryVersionAnswer {
  project: Project;
  counts: GalleryCounts;
  /** The judge model's latest notes; absent when none exist. */
  judgement?: GalleryJudgement;
  /** What it was made from (a spec, or a model's mixed answer), for the player's frame inspector; absent when unknown. */
  source?: FrameSourceInput;
}

/** The judge model's latest notes on a version (`test-runs/gallery-judge/`). */
export interface GalleryJudgement {
  /** 1 to 5 per criterion of the rubric; left out in answers to the rubric before the criteria. */
  scores?: Record<string, { score: number; reason: string }>;
  verdict: Verdict;
  summary: string;
  issues: { still: string; point: number; severity: 'major' | 'minor'; note: string }[];
  model: string;
  /** ISO time of the run. */
  at: string;
}
