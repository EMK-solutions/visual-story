import { parseStoryboardSpec, unchangedKeySnapshots, type KeySnapshotRef, type RevisionNote, type StoryboardSpec, type StoryScript } from '@visual-flow/story-core';
import type { RevisedSpecResponse } from './lab-api';
import { changeRequests, frameKey, sectionHashes, withFrames, EMPTY_REVIEW, type FrameReview, type StoryReview } from './review';
import { checkSpecText } from './SpecPanel';

/**
 * The review of a spec's storyboard as a revision request (KS5): its notes as
 * change requests named by key snapshot, and its approved key snapshots, which
 * the revision must keep. Review entries name a scene by its title and a key
 * snapshot by its number; a spec scene has the same title as its script scene.
 */
export interface RevisionRequest {
  notes: RevisionNote[];
  approved: KeySnapshotRef[];
}

export function revisionRequest(review: StoryReview, spec: StoryboardSpec): RevisionRequest {
  const sceneOf = (title: string) => spec.scenes.findIndex((scene) => scene.title === title) + 1;
  const notes = changeRequests(review)
    .filter((entry) => entry.note?.trim() && sceneOf(entry.section) > 0)
    .map((entry) => ({
      scene: sceneOf(entry.section),
      snapshot: entry.frame,
      ...(entry.step ? { step: entry.step } : {}),
      ...(entry.line ? { line: entry.line } : {}),
      note: entry.note?.trim() ?? '',
    }))
    .sort((a, b) => a.scene - b.scene || a.snapshot - b.snapshot || (a.step ?? 0) - (b.step ?? 0));
  const approved = Object.values(review.frames)
    .filter((entry) => entry.verdict === 'approved' && !entry.step && sceneOf(entry.section) > 0)
    .map((entry) => ({ scene: sceneOf(entry.section), snapshot: entry.frame }))
    .filter((ref) => !notes.some((note) => note.scene === ref.scene && note.snapshot === ref.snapshot));
  return { notes, approved };
}

/**
 * The review carried over to the revised storyboard: a key snapshot that came
 * back unchanged keeps its approval (at its new number, with its scene's new
 * hash); everything else, notes included, returns to "not reviewed".
 */
export function carriedReview(review: StoryReview, before: StoryboardSpec, after: StoryboardSpec, hashes: readonly string[]): StoryReview {
  const kept = unchangedKeySnapshots(before, after);
  const entries: FrameReview[] = [];
  after.scenes.forEach((scene, sceneIndex) =>
    scene.snapshots.forEach((_, index) => {
      const from = kept.get(`${sceneIndex + 1}.${index + 1}`);
      const oldScene = from ? before.scenes[from.scene - 1] : undefined;
      const entry = oldScene && from ? review.frames[frameKey(oldScene.title, from.snapshot)] : undefined;
      if (!entry || entry.verdict !== 'approved') return;
      entries.push({ ...entry, section: scene.title, frame: index + 1, hash: hashes[sceneIndex] ?? entry.hash });
    }),
  );
  return withFrames(EMPTY_REVIEW, entries);
}

/** The story a revision gave, with the approvals it kept, or null when there is none to show. */
export function revisedStory(result: RevisedSpecResponse | Error, review: StoryReview, before: StoryboardSpec): { spec: string; script: StoryScript; review: StoryReview } | null {
  if (result instanceof Error || !result.ok || !result.outline) return null;
  const check = checkSpecText(result.outline);
  const after = parseStoryboardSpec(result.outline);
  if (check.ok !== true || !after.ok) return null;
  return { spec: result.outline, script: check.script, review: carriedReview(review, before, after.spec, sectionHashes(check.script)) };
}
