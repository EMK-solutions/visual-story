'use client';

import type { StoryboardNote, StoryboardVersion, VersionNotApplied } from '@/lib/storyboard-doc';
import { sceneLabel } from './create-outcome';
import type { StoryboardView } from './storyboard-view';

export interface UpdateNotesPanelProps {
  /** An update version. */
  version: StoryboardVersion;
  /** Its own view: the places of the notes are named by it. */
  view: StoryboardView;
}

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;
const listOrNone = (items: readonly string[]): string => (items.length === 0 ? 'none' : items.join(', '));

/** The name in a block id the update removed: `template:step-border` and `element:step-border` give `step-border`. */
const blockNameOf = (target: string): string => target.replace(/^(template|element):/, '');

/** `The story`, `Scene 2 · On the road`, `Frame 2.1 To the door`, `Building block The parcel`, `Key visual The parcel`; by id when the place is not in the view (a block by the name in its id). */
function placeOf(note: StoryboardNote, view: StoryboardView): string {
  const target = note.target ?? '';
  if (note.scope === 'story') return 'The story';
  if (note.scope === 'scene') {
    const scene = view.scenes.find((one) => one.sceneId === target);
    return scene ? sceneLabel(scene.number, scene.title) : `Scene "${target}"`;
  }
  if (note.scope === 'frame') {
    const frame = view.scenes.flatMap((scene) => scene.frames).find((one) => one.snapshotId === target);
    return frame ? `Frame ${frame.label} ${frame.title}` : `Frame "${target}" (not in this version)`;
  }
  if (note.scope === 'block') {
    const block = view.blocks.find((one) => one.block.id === target);
    return block ? `Building block ${block.block.name}` : `Building block ${blockNameOf(target)} (not in this version)`;
  }
  const visual = view.keyVisuals.find((one) => one.id === target);
  return visual ? `Key visual ${visual.name}` : `Key visual "${target}"`;
}

function stateOf(entry: VersionNotApplied | undefined): string {
  if (entry === undefined) return 'Applied';
  return `${entry.partly ? 'Partly applied' : 'Not applied'}: ${entry.reason}`;
}

/** `Stayed as they were: frames 1.1, 1.2 · key visuals The warehouse`. */
function stayedLine(fixed: NonNullable<StoryboardVersion['update']>['fixed'], view: StoryboardView): string {
  const labelOf = new Map(view.scenes.flatMap((scene) => scene.frames.map((frame) => [frame.snapshotId, frame.label] as const)));
  const nameOf = new Map(view.keyVisuals.map((visual) => [visual.id, visual.name] as const));
  const frames = fixed.frames.map((id) => labelOf.get(id) ?? id);
  const visuals = fixed.keyVisuals.map((id) => nameOf.get(id) ?? id);
  return `Stayed as they were: frames ${listOrNone(frames)} · key visuals ${listOrNone(visuals)}`;
}

/** The notes an update was sent, each applied or not (with the model's reason), and what stayed fixed. */
export function UpdateNotesPanel({ version, view }: UpdateNotesPanelProps) {
  const { update } = version;
  return (
    <section aria-label="Notes of this update" className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800">
      <h3 className="font-semibold text-slate-900">Update of {version.basedOn ?? '?'}</h3>
      {update === undefined ? (
        <p className="text-slate-600">No record of the notes of this update.</p>
      ) : (
        <>
          <p className="text-slate-600">{`${plural(update.notes.length, 'note', 'notes')} sent · ${update.notApplied.length} not applied`}</p>
          <ul className="space-y-1">
            {update.notes.map((note) => {
              const entry = update.notApplied.find((one) => one.noteId === note.id);
              return (
                <li key={note.id} className="flex flex-wrap gap-x-2">
                  <span>{`${placeOf(note, view)}: “${note.text}”`}</span>
                  <span className={entry === undefined ? 'text-emerald-700' : 'text-amber-800'}>{stateOf(entry)}</span>
                </li>
              );
            })}
          </ul>
          <p className="text-slate-600">{stayedLine(update.fixed, view)}</p>
        </>
      )}
    </section>
  );
}
