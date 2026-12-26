import { keySnapshotGroups, storylineOutline, validateProject } from '@visual-flow/story-core';
import type { AgentMode, VersionNotApplied } from '@/lib/storyboard-doc';
import { approvalsOf, isApproved } from '@/lib/storyboard-notes';
import type { CreateResponse } from './studio-api';

/** What a create run did, in the words the studio shows. Pure. */

const SHOWN_FAULTS = 3;

export interface CreateOutcome {
  mode: AgentMode;
  attempts: { number: number; faults: number; seconds: number }[];
  /** The scenes that were made, numbered as in the story: a run of scenes leaves out those it kept. From the kept project; [] when there is none or it does not validate. */
  scenes: { number: number; title: string; frames: number }[];
  versionId: string | null;
  /** Approvals of kept key frames that were not copied, because an older version of the app drew these otherwise. */
  approvalsLeft: number;
  seconds: number;
  costUsd: number | null;
  /** Faults of the kept round (`attempts[projectAttempt - 1]`): the first three and the count. */
  faultsLeft: { shown: string[]; count: number };
  /** Why nothing was kept; null when a version was kept. */
  problem: string | null;
  /** An update: how many of its notes were not carried out (0 for a create). */
  notApplied: number;
  /** An update that stopped with nothing kept because the model changed nothing and said why for every note: the notes with their reasons; [] otherwise. */
  unapplied: VersionNotApplied[];
}

/** Product owner, 2026-12-19: an update answer that changed nothing and says why for every note ends the run with no version. */
const isStoppedUpdate = (response: CreateResponse): boolean => response.mode === 'update' && response.saved === null && response.ok && response.notApplied.length > 0;
/** The problem of a stopped update. */
export const NOTHING_UPDATED = 'No version was made: the model changed nothing and said why for each note.';

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

function scenesOf({ project, saved }: CreateResponse): CreateOutcome['scenes'] {
  if (project === null || project === undefined) return [];
  const checked = validateProject(project);
  if (!checked.ok) return [];
  const kept = saved?.version.kept?.scenes ?? [];
  return storylineOutline(checked.project).scenes.flatMap((scene, index) => (kept.includes(scene.sceneId) ? [] : [{ number: index + 1, title: scene.title, frames: keySnapshotGroups(scene).length }]));
}

function approvalsLeftOf({ saved }: CreateResponse): number {
  if (saved === null) return 0;
  const { doc, version } = saved;
  const { kept, basedOn } = version;
  if (kept === undefined || basedOn === undefined) return 0;
  return approvalsOf(doc.approvals, basedOn).filter(({ frameId }) => kept.frames.includes(frameId) && !isApproved(doc.approvals, version.id, frameId)).length;
}

function problemOf(response: CreateResponse): string | null {
  if (response.saved !== null) return null;
  if (isStoppedUpdate(response)) return NOTHING_UPDATED;
  if (response.projectAttempt !== null) return 'The storyboard was made but not kept.';
  const last = response.attempts.at(-1);
  const lines = [`No answer passed the checks in ${plural(response.attempts.length, 'answer', 'answers')}:`, ...(last?.faults.slice(0, SHOWN_FAULTS) ?? [])];
  return lines.join('\n');
}

export function createOutcome(response: CreateResponse): CreateOutcome {
  const kept = response.projectAttempt === null ? undefined : response.attempts[response.projectAttempt - 1];
  return {
    mode: response.mode,
    attempts: response.attempts.map((attempt, index) => ({ number: index + 1, faults: attempt.faults.length, seconds: attempt.seconds })),
    scenes: scenesOf(response),
    versionId: response.saved?.version.id ?? null,
    approvalsLeft: approvalsLeftOf(response),
    seconds: response.seconds,
    costUsd: response.costUsd,
    faultsLeft: { shown: kept?.faults.slice(0, SHOWN_FAULTS) ?? [], count: kept?.faults.length ?? 0 },
    problem: problemOf(response),
    notApplied: response.notApplied.length,
    unapplied: isStoppedUpdate(response) ? response.notApplied : [],
  };
}

/** `Scene 2 · On the road`; `Scene 2` alone when the scene has no title. */
export function sceneLabel(number: number, title: string): string {
  return title.trim() === '' ? `Scene ${number}` : `Scene ${number} · ${title}`;
}

/** 'Note on scene 2 · On the road'. */
export function sceneNoteLabel(number: number, title: string): string {
  const label = sceneLabel(number, title);
  return `Note on ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}

/** `0:00`, `1:15`, `10:00`. */
export function formatElapsed(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** The lines of the attempts list: `Answer 1: 4 faults, asked again (12 s)`, `Answer 2: passes the checks (10 s)`; a stopped update's last answer `changed nothing and said why for each note`. */
export function attemptLines(outcome: CreateOutcome): string[] {
  return outcome.attempts.map((attempt, index) => {
    const time = `(${Math.round(attempt.seconds)} s)`;
    const isLast = index === outcome.attempts.length - 1;
    if (attempt.faults === 0 && isLast && outcome.unapplied.length > 0) return `Answer ${attempt.number}: changed nothing and said why for each note ${time}`;
    if (attempt.faults === 0) return `Answer ${attempt.number}: passes the checks ${time}`;
    return `Answer ${attempt.number}: ${plural(attempt.faults, 'fault', 'faults')}${isLast ? '' : ', asked again'} ${time}`;
  });
}
