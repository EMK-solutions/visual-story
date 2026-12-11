/**
 * Storyboard review, kept beside a script in `<name>.review.json` (and in a
 * test run) and out of the script itself. Each **key frame** is approved or
 * sent back with a note. An entry is structured so it can later be sent to the
 * authoring model as a change request: which section, which frame, the line
 * spoken there, and what should change. It also keeps a hash of the section's
 * script when it was reviewed, so a later edit shows as "changed since review".
 */

export type SectionVerdict = 'approved' | 'changes';

export interface FrameReview {
  /** Section (script scene) title. */
  section: string;
  /** 1-based key frame number within the section. */
  frame: number;
  /** The line spoken on that frame, for context when the entry is read alone. */
  line: string;
  verdict: SectionVerdict;
  note?: string;
  /** Hash of the section's script content when it was reviewed. */
  hash: string;
}

/** A whole-section verdict, from before reviews were per frame. Read, never written. */
export interface SectionReview {
  verdict: SectionVerdict;
  note?: string;
  hash: string;
}

export interface StoryReview {
  /** By `frameKey(section, frame)`. */
  frames: Record<string, FrameReview>;
  /** Legacy whole-section verdicts, by section title. */
  sections: Record<string, SectionReview>;
}

export type SectionStatus = 'unreviewed' | SectionVerdict | 'changed';
/** A section's frames: all approved, some sent back, some changed since, partly or not reviewed. */
export type SectionSummary = SectionStatus | 'partial';

export const EMPTY_REVIEW: StoryReview = { frames: {}, sections: {} };

export function frameKey(section: string, frame: number): string {
  return `${section}#${frame}`;
}

export function parseReview(text: string | null): StoryReview {
  if (!text) return EMPTY_REVIEW;
  try {
    return reviewFrom(JSON.parse(text));
  } catch {
    return EMPTY_REVIEW;
  }
}

/** A review from stored JSON; unknown or malformed entries are dropped. */
export function reviewFrom(value: unknown): StoryReview {
  if (!isRecord(value)) return EMPTY_REVIEW;
  const frames: Record<string, FrameReview> = {};
  if (isRecord(value.frames)) {
    for (const entry of Object.values(value.frames)) {
      const frame = frameFrom(entry);
      if (frame) frames[frameKey(frame.section, frame.frame)] = frame;
    }
  }
  const sections: Record<string, SectionReview> = {};
  if (isRecord(value.sections)) {
    for (const [title, entry] of Object.entries(value.sections)) {
      if (isRecord(entry) && isVerdict(entry.verdict) && typeof entry.hash === 'string') {
        sections[title] = { verdict: entry.verdict, hash: entry.hash, ...(typeof entry.note === 'string' && entry.note ? { note: entry.note } : {}) };
      }
    }
  }
  return { frames, sections };
}

function frameFrom(entry: unknown): FrameReview | null {
  if (!isRecord(entry) || !isVerdict(entry.verdict) || typeof entry.hash !== 'string') return null;
  if (typeof entry.section !== 'string' || typeof entry.frame !== 'number') return null;
  return {
    section: entry.section,
    frame: entry.frame,
    line: typeof entry.line === 'string' ? entry.line : '',
    verdict: entry.verdict,
    hash: entry.hash,
    ...(typeof entry.note === 'string' && entry.note ? { note: entry.note } : {}),
  };
}

/** Set or clear one frame's review. */
export function withFrame(review: StoryReview, section: string, frame: number, entry: FrameReview | null): StoryReview {
  const key = frameKey(section, frame);
  const rest = Object.fromEntries(Object.entries(review.frames).filter(([other]) => other !== key));
  return { ...review, frames: entry ? { ...rest, [key]: entry } : rest };
}

/** Set several frames at once, such as "approve the rest". */
export function withFrames(review: StoryReview, entries: FrameReview[]): StoryReview {
  return entries.reduce((next, entry) => withFrame(next, entry.section, entry.frame, entry), review);
}

export function frameStatus(entry: FrameReview | undefined, hash: string | undefined): SectionStatus {
  if (!entry) return 'unreviewed';
  return hash !== undefined && entry.hash !== hash ? 'changed' : entry.verdict;
}

/** One status for a section from its frames' statuses. */
export function summarise(statuses: SectionStatus[]): SectionSummary {
  if (statuses.length === 0 || statuses.every((status) => status === 'unreviewed')) return 'unreviewed';
  if (statuses.includes('changes')) return 'changes';
  if (statuses.includes('changed')) return 'changed';
  return statuses.every((status) => status === 'approved') ? 'approved' : 'partial';
}

/** Frames sent back with a note, in story order: the change requests for an agent. */
export function changeRequests(review: StoryReview): FrameReview[] {
  return Object.values(review.frames).filter((entry) => entry.verdict === 'changes');
}

/**
 * One hash per script scene, in order: the scene's steps, the opening still for
 * the first scene, and the elements the scene names.
 */
export function sectionHashes(script: unknown): string[] {
  if (!isRecord(script) || !Array.isArray(script.scenes)) return [];
  const elements = Array.isArray(script.elements) ? script.elements.filter(isRecord) : [];
  return script.scenes.map((scene, index) => {
    const own = JSON.stringify(index === 0 ? [script.start, scene] : [scene]);
    const named = elements.filter((element) => typeof element.id === 'string' && own.includes(`"${element.id}"`));
    return hashText(own + JSON.stringify(named));
  });
}

export function hashText(text: string): string {
  let value = 0;
  for (let index = 0; index < text.length; index += 1) value = (value * 31 + text.charCodeAt(index)) | 0;
  return `${text.length}-${(value >>> 0).toString(36)}`;
}

function isVerdict(value: unknown): value is SectionVerdict {
  return value === 'approved' || value === 'changes';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
