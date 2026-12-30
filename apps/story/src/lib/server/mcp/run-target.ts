import type { EditionView } from '@/lib/server/storyboards';
import { versionsFullError } from '@/lib/server/storyboard-run';
import type { AgentMode, StoryboardDoc } from '@/lib/storyboard-doc';
import { versionKind } from '@/lib/version-kind';
import type { AgentRequest } from './agent-call';
import { openForTool } from './open-storyboard';
import { ToolError } from './tool';

/** The fields that estimate, start and the own-model tools share. */
export interface RunAsk {
  storyboardId: string;
  editionId?: string;
  mode: AgentMode;
  sceneIds?: readonly string[];
  /** The version a run of chosen scenes or an update starts from. Left out: the current one. Null: none, when an earlier request was made without a base (own-model-tools); the tools do not take it. */
  baseVersionId?: string | null;
}

export interface RunTarget {
  view: EditionView;
  request: AgentRequest;
}

const NEEDS_DRAFT = 'An animated draft of chosen scenes needs an animated draft as its base';

const WHOLE_HAS_NO_BASE =
  'baseVersionId goes with sceneIds. Without them the whole script is drawn anew, an animated draft too: it does not start from the key frames of a version.';

/** The version that a run of chosen scenes builds on, null: none; undefined for a run of the whole script, which takes no base. */
export function basedOnOf({ currentVersionId }: Pick<StoryboardDoc, 'currentVersionId'>, { sceneIds, baseVersionId }: Pick<RunAsk, 'sceneIds' | 'baseVersionId'>): string | null | undefined {
  if (sceneIds !== undefined) return baseVersionId === undefined ? currentVersionId : baseVersionId;
  // Null says "no base", which is what a run of the whole script has.
  if (typeof baseVersionId === 'string') throw new ToolError(WHOLE_HAS_NO_BASE);
  return undefined;
}

/** The version whose notes an update carries out. Its kind does not matter: a draft stays a draft. */
function updatedVersion({ currentVersionId }: Pick<StoryboardDoc, 'currentVersionId'>, { sceneIds, baseVersionId }: RunAsk): string {
  if (sceneIds !== undefined) throw new ToolError('sceneIds does not go with mode update: the notes say what changes.');
  const basedOn = baseVersionId ?? currentVersionId;
  if (basedOn === null) throw new ToolError('The storyboard has no version to update yet. Make key frames first.');
  return basedOn;
}

/** Throws when the base holds the other kind of pictures than the mode makes. */
export function checkKind({ versions }: Pick<StoryboardDoc, 'versions'>, mode: AgentMode, basedOn: string | null): void {
  const base = versions.find(({ id }) => id === basedOn);
  const isDraft = base !== undefined && versionKind(base) === 'animated';
  if (mode === 'animated' && !isDraft) throw new ToolError(`${NEEDS_DRAFT}, and ${base === undefined ? 'there is none yet' : `${base.id} holds key frames`}.`);
  if (mode === 'key-frames' && isDraft) {
    throw new ToolError(`Version ${base.id} is an animated draft: use mode animated, or give the baseVersionId of a version with key frames.`);
  }
}

/** Finds the variant and the base version of a run; throws a `ToolError` when it cannot be made. The route refuses the rest. */
export async function runTarget(ask: RunAsk): Promise<RunTarget> {
  const { storyboardId, mode, sceneIds } = ask;
  const view = await openForTool(storyboardId, ask.editionId, ask.baseVersionId ?? undefined);
  const full = versionsFullError(view.doc);
  if (full !== null) throw new ToolError(full);
  const request: AgentRequest = { mode, storyboardId, editionId: view.editionId };
  if (mode === 'update') return { view, request: { ...request, basedOn: updatedVersion(view.doc, ask) } };
  const basedOn = basedOnOf(view.doc, ask);
  if (sceneIds === undefined || basedOn === undefined) return { view, request };
  checkKind(view.doc, mode, basedOn);
  return { view, request: { ...request, sceneIds, basedOn } };
}
