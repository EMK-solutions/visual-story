import { after } from 'next/server';
import { z } from 'zod';
import type { ModeEstimate } from '@/lib/storyboard-estimate';
import { appPerson, LEAST_TOKEN_SECONDS } from '@/lib/auth/client-token';
import { estimateScenes, estimateStoryboard } from '@/lib/server/storyboard-estimate';
import { versionsFullError } from '@/lib/server/storyboard-run';
import { readAllVersions, readEdition, readVersion } from '@/lib/server/storyboards';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { linkEdition, studioLink } from './answers';
import { creditNote } from './credits';
import { RUN_FIELDS, runInput, runMode, storyboardId } from './fields';
import { estimateLine, OWN_MODEL, runAnswer } from './generation-answers';
import { RUN_ID, startRun, waitForRun } from './generation-runs';
import { openForTool } from './open-storyboard';
import { basedOnOf, checkKind, runTarget, type RunAsk } from './run-target';
import { harnessWords } from './run-words';
import { scriptBehindOf } from './script-behind';
import { studioTool, ToolError, type StudioTool } from './tool';

const NO_RUN = 'No such run. Only the last run of a storyboard is known. get_storyboard lists the versions.';

interface Estimated {
  problem: string | null;
  segments: number;
  estimates: readonly ModeEstimate[];
}

/** Words of a file that is missing stay in the log. */
function guideFailed(error: unknown): never {
  console.error('mcp: no estimate could be made', error);
  throw new ToolError('The guide could not be loaded.');
}

async function wholeEstimate(doc: StoryboardDoc): Promise<Estimated> {
  const full = versionsFullError(doc);
  if (full !== null) return { problem: full, segments: 0, estimates: [] };
  const history = await readAllVersions(doc.id);
  const { problem, segments, estimates } = await estimateStoryboard(doc, process.env, history).catch(guideFailed);
  return { problem, segments, estimates: estimates === null ? [] : Object.values(estimates) };
}

async function scenesEstimate(doc: StoryboardDoc, sceneIds: readonly string[], basedOn: string | null): Promise<Estimated> {
  const base = basedOn === null ? null : await readVersion(doc.id, basedOn);
  // Deleted since the storyboard was read: without this it would be estimated as a first run.
  if (basedOn !== null && base === null) throw new ToolError('No such version.');
  const history = await readAllVersions(doc.id);
  const { problem, segments, estimate } = await estimateScenes(doc, sceneIds, base, process.env, history).catch(guideFailed);
  return { problem, segments, estimates: estimate === null ? [] : [estimate] };
}

async function estimateGeneration({ mode, ...ask }: Omit<RunAsk, 'mode'> & { mode?: ModeEstimate['mode'] }): Promise<object> {
  const { doc } = await openForTool(ask.storyboardId, ask.editionId, ask.baseVersionId ?? undefined);
  const basedOn = basedOnOf(doc, ask);
  // A mode that the base of the chosen scenes does not fit is refused as its run would be.
  if (mode !== undefined && ask.sceneIds !== undefined) checkKind(doc, mode, basedOn ?? null);
  const { problem, segments, estimates: all } = await (ask.sceneIds === undefined ? wholeEstimate(doc) : scenesEstimate(doc, ask.sceneIds, basedOn ?? null));
  const estimates = mode === undefined ? all : all.filter((estimate) => estimate.mode === mode);
  return {
    storyboardId: doc.id,
    segments,
    ...(problem === null ? {} : { problem: harnessWords(problem) }),
    ...(estimates.length === 0 ? {} : { estimates: Object.fromEntries(estimates.map((estimate) => [estimate.mode, estimateLine(estimate)])) }),
    note: creditNote(),
    ownModel: OWN_MODEL,
  };
}

/** Throws when the token of the app would end before a run saves with it. Without an app there is no such limit. */
function checkTimeForRun(now: number = Date.now()): void {
  const app = appPerson();
  if (app === null) return;
  const secondsLeft = (app.endsAt - now) / 1000;
  if (secondsLeft >= LEAST_TOKEN_SECONDS) return;
  // The next full minute, so that the token has ended by then: the app renews it only after its end.
  const minutes = Math.max(0, Math.floor(secondsLeft / 60)) + 1;
  const wait = minutes === 1 ? '1 minute' : `${minutes} minutes`;
  throw new ToolError(`No run was started and no credits were used: the log-in of this app has to be renewed first, or it could end before the run is saved. The app renews it by itself. Call start_generation again in ${wait}.`);
}

async function startGeneration(ask: RunAsk): Promise<object> {
  const { request } = await runTarget(ask);
  checkTimeForRun();
  const started = await startRun(request);
  if (started.kind === 'taken') {
    // Null: the other one was refused in the same moment.
    if (started.run === null) throw new ToolError('Another run was just starting on this storyboard. Call start_generation again.');
    throw new ToolError(`A run works on this storyboard already: ${started.run.id}. Ask get_generation how far it is.`);
  }
  // The server stays alive after the answer until the run has ended.
  after(started.ended);
  return { storyboardId: ask.storyboardId, runId: started.run.id, state: 'working', next: 'Call get_generation with this runId. A run takes about 3 minutes.' };
}

async function getGeneration(args: { storyboardId: string; runId: string }, origin: string): Promise<object> {
  const run = await waitForRun(args.storyboardId, args.runId);
  if (run === null) throw new ToolError(NO_RUN);
  const isChecked = run.outcome !== null && run.outcome.kind !== 'failed';
  const view = isChecked ? await readEdition(args.storyboardId, { editionId: run.editionId }) : null;
  const updated = run.mode === 'update' && run.outcome?.kind === 'kept' ? run.outcome.versionId : null;
  return {
    ...args,
    ...runAnswer(run, Date.now(), view?.doc.notes),
    ...(view === null || updated === null ? {} : await scriptBehindOf(view.doc, updated)),
    ...(view === null || run.outcome?.kind !== 'kept' ? {} : { link: studioLink(origin, args.storyboardId, 4, linkEdition(view)) }),
  };
}

export const GENERATION_TOOLS: readonly StudioTool[] = [
  studioTool({
    name: 'estimate_generation',
    title: 'Estimate a run',
    description: "What a run of our server's model would about cost and take, or why none can be made. With sceneIds only the mode of the base version can be made, so only that one is there. It calls no model. Show it to the person before start_generation.",
    access: 'read',
    input: runInput({ ...RUN_FIELDS, mode: z.enum(['key-frames', 'animated']).optional().describe('Only the estimate of this mode. An update has none') }),
    run: (args) => estimateGeneration(args),
  }),
  studioTool({
    name: 'start_generation',
    title: "Start a run of our server's model",
    description:
      "Asks our server's model for the pictures. It costs credits. Use it only when the person asks for our server's model; by default you write the pictures yourself, see get_own_model_request. Before you call it, show the person the numbers of estimate_generation and get a yes. mode key-frames makes a storyboard of key frames, animated a draft with all moves, drawn anew from the script and not from the key frames of a version. sceneIds makes only these scenes and keeps the others of the base version. mode update carries out the notes of a version (see add_notes); baseVersionId says which, left out: the current one. There is no estimate for an update: say so when you ask the person. It answers at once with a runId.",
    access: 'change',
    isOpenWorld: true,
    input: runInput({ ...RUN_FIELDS, mode: runMode }),
    run: (args) => startGeneration(args),
  }),
  studioTool({
    name: 'get_generation',
    title: 'Ask how far a run is',
    description:
      'How far a run is. It waits up to 40 seconds for the end, so call it again while state is "working". When it is done it gives the new version and the link to Review.',
    access: 'read',
    input: z.strictObject({
      storyboardId,
      runId: z.string().regex(RUN_ID, 'Not a run id. Take it from start_generation.').describe('The run, from start_generation'),
    }),
    run: (args, { origin }) => getGeneration(args, origin),
  }),
];
