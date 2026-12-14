import type { KeySnapshotRef, MovedSnapshot, NotApplied, RemovedSnapshot, RevisionNote } from '@visual-flow/story-core';
/** Browser calls to the lab's dev-only routes. Each throws with the route's `error` text. */

export type ProviderId = 'anthropic' | 'openai' | 'google' | 'ollama';

/** Which model answers an agent request. */
export interface ModelChoice {
  provider: ProviderId;
  model: string;
}

/** Token counts summed over one agent request's calls, retries included. */
export interface ModelUsage {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
}

/** What every agent response reports about the model call. */
export interface ModelReport {
  provider: ProviderId;
  model: string;
  usage: ModelUsage;
  /** Estimate from the catalog's price table; null when the model has no price. */
  costUsd: number | null;
  seconds: number;
}

export interface ProviderStatus {
  id: ProviderId;
  label: string;
  hasKey: boolean;
  defaultModel: string;
  models: { id: string; label: string }[];
}

export async function fetchProviders(): Promise<{ providers: ProviderStatus[]; defaultChoice: ModelChoice }> {
  return json(await fetch('/api/models', { cache: 'no-store' }));
}

export interface GenerateResponse extends ModelReport {
  ok: boolean;
  attempts: number;
  issues: string[];
  script: unknown;
  /** Set when the model's scripts did not play and the outline's baseline script came back instead. */
  fallback: { issues: string[] } | null;
  /** Short hash of the guide the model was given. */
  guideVersion: string;
}

export async function json<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`);
  return data;
}

/** `script.json`, `outline.md` or `review.json` next to each other in `apps/story/scripts/`. */
export type LabFileKind = 'script' | 'outline' | 'spec' | 'review' | 'narration';

export async function fetchScriptNames(kind: LabFileKind = 'script'): Promise<string[]> {
  return (await json<{ names: string[] }>(await fetch(`/api/scripts?kind=${kind}`, { cache: 'no-store' }))).names;
}

export async function fetchScript(name: string, kind: LabFileKind = 'script'): Promise<string> {
  const url = `/api/scripts?kind=${kind}&name=${encodeURIComponent(name)}`;
  return (await json<{ text: string }>(await fetch(url, { cache: 'no-store' }))).text;
}

/** The file's text, or null when it does not exist. Throws when that can't be found out. */
export async function fetchIfThere(name: string, kind: LabFileKind): Promise<string | null> {
  const url = `/api/scripts?kind=${kind}&optional=1&name=${encodeURIComponent(name)}`;
  return (await json<{ text: string | null }>(await fetch(url, { cache: 'no-store' }))).text;
}

/** The file's text, or null when it does not exist (or cannot be read). */
export async function fetchOptional(name: string, kind: LabFileKind): Promise<string | null> {
  try {
    return await fetchIfThere(name, kind);
  } catch {
    return null;
  }
}

export async function saveScript(name: string, text: string, kind: LabFileKind = 'script'): Promise<void> {
  await json(
    await fetch('/api/scripts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, text, kind }) }),
  );
}

export type GenerateRequest = { intent: string } | { outline: string };

export async function generate(request: GenerateRequest, model: ModelChoice | null): Promise<GenerateResponse> {
  const response = await fetch('/api/story-agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(model ? { ...request, model } : request),
  });
  const data = (await response.json().catch(() => ({}))) as GenerateResponse & { error?: string; issues?: string[] };
  if (!response.ok) throw new Error([data.error ?? `Request failed (${response.status})`, ...(data.issues ?? [])].join('\n'));
  return data;
}

export interface DraftOutlineResponse extends ModelReport {
  ok: boolean;
  attempts: number;
  issues: string[];
  /** The issues of every attempt, the last failed one included (spec drafts and revisions only). */
  attemptIssues?: string[][];
  /** The last draft as outline text, or null when no draft had the right shape. */
  outline: string | null;
  /** Short hash of the guide the model was given. */
  guideVersion: string;
}

/** What *Describe* drafts: a storyboard spec (KS3), or an outline (v1). */
export type DraftKind = 'spec' | 'outline';

/** A script the author wrote, and the spoken seconds of each of its segments; null: estimated. */
export interface NarrationRequest {
  text: string;
  seconds: number[] | null;
}

/** Brief → storyboard spec. Answers in the outline's shape, with the spec text in `outline`, so runs log both alike. */
export const draftSpec = (brief: string, model: ModelChoice | null): Promise<DraftOutlineResponse> => askForSpec({ brief }, model);

/** Script → storyboard spec with the author's words. Answers as `draftSpec` does. */
export const draftFromNarration = (narration: NarrationRequest, model: ModelChoice | null): Promise<DraftOutlineResponse> => askForSpec({ narration }, model);

async function askForSpec(request: { brief: string } | { narration: NarrationRequest }, model: ModelChoice | null): Promise<DraftOutlineResponse> {
  const response = await fetch('/api/spec-agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(model ? { ...request, model } : request),
  });
  const result = await json<Omit<DraftOutlineResponse, 'outline'> & { spec: string | null }>(response);
  const { spec, ...rest } = result;
  return { ...rest, outline: spec };
}

/** What a revision sends: the spec text, its notes and approved key snapshots, and the run's feedback. */
export interface ReviseSpecRequest {
  spec: string;
  notes: RevisionNote[];
  approved: KeySnapshotRef[];
  feedback?: string;
  /** The words are those of the author's script, and stay as they are. */
  keepWords?: boolean;
}

/** A revision's answer: the outline's shape (the spec text in `outline`), plus the notes not carried out and the key snapshots that are gone or moved. */
export interface RevisedSpecResponse extends DraftOutlineResponse {
  notApplied: NotApplied[];
  removed: RemovedSnapshot[];
  /** Key snapshots that changed places although nothing clearly asks for that. */
  moved: MovedSnapshot[];
  /** The revised spec equals the one sent. */
  unchanged: boolean;
}

/** Spec + review notes → revised spec. */
export async function reviseSpec(request: ReviseSpecRequest, model: ModelChoice | null): Promise<RevisedSpecResponse> {
  const response = await fetch('/api/revise-agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(model ? { ...request, model } : request),
  });
  const result = await json<Omit<RevisedSpecResponse, 'outline'> & { spec: string | null }>(response);
  const { spec, ...rest } = result;
  return { ...rest, notApplied: rest.notApplied ?? [], removed: rest.removed ?? [], moved: rest.moved ?? [], unchanged: rest.unchanged ?? false, outline: spec };
}

/** Brief → outline: the model drafts an outline from the person's own words. */
export async function draftOutline(brief: string, model: ModelChoice | null): Promise<DraftOutlineResponse> {
  const response = await fetch('/api/outline-agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(model ? { brief, model } : { brief }),
  });
  return json<DraftOutlineResponse>(response);
}
