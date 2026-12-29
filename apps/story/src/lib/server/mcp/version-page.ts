import { contrastWarnings, hintWords, type FrameView, type StoryboardView } from '@/components/create/storyboard-view';
import { versionModeText } from '@/components/create/studio-steps';
import { madeBy } from '@/lib/generation-input';
import type { VersionRead } from '@/lib/server/storyboards';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { isApproved, notesOf } from '@/lib/storyboard-notes';
import { versionKind } from '@/lib/version-kind';
import { creditsOf } from './credits';

/** A version in words, in pages. Pure. */

/** The most characters of one answer: harnesses cut long answers off. A single scene can be longer. */
export const VERSION_ANSWER_CHARS = 30_000;
/** The most of each list, and the longest texts. */
export const VERSION_LIMITS = { notes: 20, noteChars: 300, notApplied: 20, blocks: 30, places: 30, warnings: 20, wordChars: 300 } as const;

type Marks = Pick<StoryboardDoc, 'notes' | 'approvals'>;
type Fields = Readonly<Record<string, unknown>>;

export interface SceneAnswer {
  id: string;
  /** The scene of the script; left out when not known. */
  scriptSceneId?: string;
  number: number;
  title: string;
  frames: object[];
}

/** At most `limit` characters, the last one `…` when something is gone; never half a character. */
export function cutText(text: string, limit: number): string {
  if (text.length <= limit) return text;
  return `${text.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/, '')}…`;
}

/** The field with the first `limit` items; none for an empty list. `<name>Total` beside a list that was cut. */
export function listField(name: string, items: readonly unknown[], limit = Infinity): Fields {
  if (items.length === 0) return {};
  return { [name]: items.slice(0, limit), ...(items.length > limit ? { [`${name}Total`]: items.length } : {}) };
}

const places = (labels: readonly string[]): Fields => listField('seenIn', labels, VERSION_LIMITS.places);

/** The number of the version's notes and the newest of them, the newest first; nothing without notes. */
export function notesField(all: StoryboardDoc['notes'], versionId: string): Fields {
  const notes = notesOf(all, versionId);
  if (notes.length === 0) return {};
  const newest = notes
    .slice(-VERSION_LIMITS.notes)
    .reverse()
    .map(({ id, scope, target, text }) => ({ id, scope, ...(target === undefined ? {} : { target }), text: cutText(text, VERSION_LIMITS.noteChars) }));
  return { notes: { total: notes.length, newest } };
}

function runFields({ version }: Pick<VersionRead, 'version'>): Fields {
  const { costUsd, input } = version;
  const credits = creditsOf(costUsd);
  return {
    ...(credits === null ? {} : { credits }),
    ...(input.run === undefined ? {} : { answers: input.run.attempts, faultsLeft: input.run.faults }),
  };
}

/** What is said once of a version. */
export function versionHead(read: Pick<VersionRead, 'version'>, view: StoryboardView, { notes }: Pick<Marks, 'notes'>): Fields {
  const { version } = read;
  const isDraft = versionKind(version) === 'animated';
  const visuals = isDraft ? [] : view.keyVisuals.map(({ id, name, role, frameLabels }) => ({ id, name, role, ...places(frameLabels) }));
  const blocks = view.blocks.map(({ block, frameLabels }) => ({ id: block.id, name: block.name, ...places(frameLabels) }));
  const warnings = contrastWarnings(version).map((text) => cutText(text, VERSION_LIMITS.wordChars));
  const notApplied = (version.update?.notApplied ?? []).map(({ noteId, partly, reason }) => ({ noteId, partly, reason }));
  return {
    made: versionModeText(version),
    holds: isDraft ? 'animated draft' : 'key frames',
    model: madeBy(version.input),
    createdAt: version.createdAt,
    ...runFields(read),
    ...listField('keyVisuals', visuals),
    ...listField('blocks', blocks, VERSION_LIMITS.blocks),
    ...listField('warnings', warnings, VERSION_LIMITS.warnings),
    ...listField('notApplied', notApplied, VERSION_LIMITS.notApplied),
    ...listField('notesToCheck', version.update?.toCheck ?? [], VERSION_LIMITS.notApplied),
    ...notesField(notes, version.id),
  };
}

const hintField = ({ hint, keeps }: FrameView): Fields => (hint === null ? {} : { hint: { moves: hintWords(hint), text: hint.text, ...listField('keeps', keeps) } });

/** Each scene of a version with its key frames. */
export function versionScenes(view: StoryboardView, { version }: Pick<VersionRead, 'version'>, { approvals }: Pick<Marks, 'approvals'>): SceneAnswer[] {
  const isDraft = versionKind(version) === 'animated';
  const frameAnswer = (frame: FrameView): object => ({
    id: frame.snapshotId,
    place: frame.label,
    title: frame.title,
    words: cutText(frame.segments.map(({ text }) => text).join(' '), VERSION_LIMITS.wordChars),
    ...(isDraft || frame.isFirst ? {} : hintField(frame)),
    ...(isApproved(approvals, version.id, frame.snapshotId) ? { isApproved: true } : {}),
  });
  return view.scenes.map(({ sceneId, number, title, frames }) => {
    const scriptSceneId = version.scenes?.find(({ answerSceneId }) => answerSceneId === sceneId)?.sceneId ?? null;
    return { id: sceneId, ...(scriptSceneId === null ? {} : { scriptSceneId }), number, title, frames: frames.map(frameAnswer) };
  });
}

/** The scenes from number `from` (counts from 1) that fit in one answer, at least one. The head stands only before the first scene. */
export function versionPage(head: Fields, scenes: readonly SceneAnswer[], from: number): Fields & { scenes: SceneAnswer[]; nextScene?: number } {
  const pageOf = (count: number) => {
    const next = from + count;
    return { ...(from === 1 ? head : {}), scenes: scenes.slice(from - 1, next - 1), ...(next <= scenes.length ? { nextScene: next } : {}) };
  };
  let count = 1;
  while (from + count <= scenes.length && JSON.stringify(pageOf(count + 1)).length <= VERSION_ANSWER_CHARS) count += 1;
  return pageOf(count);
}
