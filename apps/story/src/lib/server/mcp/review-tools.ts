import { z } from 'zod';
import { versionModeText } from '@/components/create/studio-steps';
import { editStoryboard, restoreVersion, type EditionView } from '@/lib/server/storyboards';
import { MAX_UPDATE_ITEMS, NOTE_TARGET_LIMIT, NOTE_TEXT_LIMIT, type StoryboardDoc, type StoryboardEdit } from '@/lib/storyboard-doc';
import { isApproved } from '@/lib/storyboard-notes';
import { linkEdition, studioLink } from './answers';
import { MAX_LISTED_IDS, noteIds, storyboardId, versionId } from './fields';
import { openForTool } from './open-storyboard';
import { withFrames, withNewNotes, withoutNotes, type WantedNote } from './review-change';
import { studioTool, ToolError, type StudioTool } from './tool';
import { notesField } from './version-page';
import { readVersionView } from './version-view';

/** The tools of the *Review* step. The version names its variant, so none of them takes one. */

const NO_STORYBOARD = 'No such storyboard.';

/** Saves what `change` gives back, made from the document of its turn. */
async function saveReview(opened: EditionView, change: (doc: StoryboardDoc) => Partial<StoryboardEdit>): Promise<StoryboardDoc> {
  const result = await editStoryboard(opened.doc.id, change, new Date(), opened.editionId);
  if (result.kind !== 'ok') throw new ToolError(NO_STORYBOARD);
  return result.value;
}

const reviewLink = (origin: string, opened: EditionView): string => studioLink(origin, opened.doc.id, 4, linkEdition(opened));

async function addNotes(args: { storyboardId: string; versionId: string; notes: WantedNote[] }, origin: string): Promise<object> {
  const opened = await openForTool(args.storyboardId, undefined, args.versionId);
  const { view } = await readVersionView(opened.doc.id, args.versionId);
  let added: string[] = [];
  const doc = await saveReview(opened, (current) => {
    const made = withNewNotes(current, args.versionId, view, args.notes, new Date());
    added = made.added;
    return { notes: made.notes };
  });
  return { storyboardId: doc.id, versionId: args.versionId, added, ...notesField(doc.notes, args.versionId), link: reviewLink(origin, opened) };
}

async function deleteNotes(args: { storyboardId: string; versionId: string; noteIds: string[] }, origin: string): Promise<object> {
  const opened = await openForTool(args.storyboardId, undefined, args.versionId);
  const doc = await saveReview(opened, (current) => ({ notes: withoutNotes(current, args.versionId, args.noteIds) }));
  return { storyboardId: doc.id, versionId: args.versionId, ...notesField(doc.notes, args.versionId), link: reviewLink(origin, opened) };
}

async function approveFrames(args: { storyboardId: string; versionId: string; frameIds: string[]; approved: boolean }, origin: string): Promise<object> {
  const opened = await openForTool(args.storyboardId, undefined, args.versionId);
  const { view } = await readVersionView(opened.doc.id, args.versionId);
  const doc = await saveReview(opened, (current) => ({ approvals: withFrames(current, args.versionId, view, args.frameIds, args.approved, new Date()) }));
  const frames = view.scenes.flatMap((scene) => scene.frames);
  const approved = frames
    .filter(({ snapshotId }) => isApproved(doc.approvals, args.versionId, snapshotId))
    .map(({ snapshotId, label }) => ({ id: snapshotId, place: label }));
  return { storyboardId: doc.id, versionId: args.versionId, approved, frames: frames.length, link: reviewLink(origin, opened) };
}

async function restore(args: { storyboardId: string; versionId: string }, origin: string): Promise<object> {
  const opened = await openForTool(args.storyboardId, undefined, args.versionId);
  let { doc } = opened;
  if (doc.currentVersionId !== args.versionId) {
    const result = await restoreVersion(doc.id, args.versionId);
    if (result.kind !== 'ok') throw new ToolError(result.kind === 'missing' ? NO_STORYBOARD : 'No such version.');
    doc = result.value;
  }
  const version = doc.versions.find(({ id }) => id === args.versionId);
  if (version === undefined) throw new ToolError('No such version.');
  return { storyboardId: doc.id, currentVersionId: args.versionId, made: versionModeText(version), link: reviewLink(origin, opened) };
}

const wantedNote = z.strictObject({
  scope: z.enum(['story', 'scene', 'frame', 'block']),
  target: z.string().min(1).max(NOTE_TARGET_LIMIT).optional().describe('The id of the scene, key frame or building block, from get_version. A scene also takes its id from get_storyboard'),
  text: z
    .string()
    .max(NOTE_TEXT_LIMIT)
    .refine((text) => text.trim() !== '', 'Write what should change.')
    .describe('What should change'),
});

const frameIds = z
  .array(z.string().min(1).max(NOTE_TARGET_LIMIT))
  .min(1)
  .max(MAX_LISTED_IDS)
  .refine((ids) => new Set(ids).size === ids.length, 'Each key frame once.')
  .describe('Key frames of the version, from get_version');

export const REVIEW_TOOLS: readonly StudioTool[] = [
  studioTool({
    name: 'add_notes',
    title: 'Write notes on a version',
    description:
      'Writes notes on a version: what should change in its pictures. scope story is the whole story; scene, frame (a key frame) and block (a building block) need target, an id from get_version. Notes change nothing by themselves: an update carries them out, get_own_model_request with mode update.',
    access: 'change',
    input: z.strictObject({ storyboardId, versionId, notes: z.array(wantedNote).min(1).max(MAX_UPDATE_ITEMS) }),
    run: (args, { origin }) => addNotes(args, origin),
  }),
  studioTool({
    name: 'delete_notes',
    title: 'Delete notes',
    description: 'Deletes notes of a version. The person may have written them: ask first. If one id is wrong, nothing is deleted.',
    access: 'change',
    isDestructive: true,
    input: z.strictObject({ storyboardId, versionId, noteIds: noteIds.describe('Notes of the version, from get_version') }),
    run: (args, { origin }) => deleteNotes(args, origin),
  }),
  studioTool({
    name: 'approve_frames',
    title: 'Approve key frames',
    description:
      'Approves key frames of a version, or takes the approval back with approved false. An update never changes an approved key frame. Approve only when the person says that a frame is approved or finished: "leave it as it is" is no approval.',
    access: 'change',
    input: z.strictObject({ storyboardId, versionId, frameIds, approved: z.boolean().default(true) }),
    run: (args, { origin }) => approveFrames(args, origin),
  }),
  studioTool({
    name: 'restore_version',
    title: 'Restore a version',
    description: 'Makes an earlier version the current one. No version is lost, and the script does not change.',
    access: 'change',
    input: z.strictObject({ storyboardId, versionId }),
    run: (args, { origin }) => restore(args, origin),
  }),
];
