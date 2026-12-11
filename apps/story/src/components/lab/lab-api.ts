/** Browser calls to the lab's dev-only routes. Each throws with the route's `error` text. */

export interface GenerateResponse {
  ok: boolean;
  attempts: number;
  issues: string[];
  script: unknown;
  /** Set when the model's scripts did not play and the outline's baseline script came back instead. */
  fallback: { issues: string[] } | null;
  model: string;
  /** Short hash of the guide the model was given. */
  guideVersion: string;
  seconds: number;
}

async function json<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`);
  return data;
}

/** `script.json`, `outline.md` or `review.json` next to each other in `apps/story/scripts/`. */
export type LabFileKind = 'script' | 'outline' | 'review';

export async function fetchScriptNames(kind: LabFileKind = 'script'): Promise<string[]> {
  return (await json<{ names: string[] }>(await fetch(`/api/scripts?kind=${kind}`, { cache: 'no-store' }))).names;
}

export async function fetchScript(name: string, kind: LabFileKind = 'script'): Promise<string> {
  const url = `/api/scripts?kind=${kind}&name=${encodeURIComponent(name)}`;
  return (await json<{ text: string }>(await fetch(url, { cache: 'no-store' }))).text;
}

/** The file's text, or null when it does not exist (or cannot be read). */
export async function fetchOptional(name: string, kind: LabFileKind): Promise<string | null> {
  const url = `/api/scripts?kind=${kind}&optional=1&name=${encodeURIComponent(name)}`;
  try {
    return (await json<{ text: string | null }>(await fetch(url, { cache: 'no-store' }))).text;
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

export async function generate(request: GenerateRequest): Promise<GenerateResponse> {
  const response = await fetch('/api/story-agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  const data = (await response.json().catch(() => ({}))) as GenerateResponse & { error?: string; issues?: string[] };
  if (!response.ok) throw new Error([data.error ?? `Request failed (${response.status})`, ...(data.issues ?? [])].join('\n'));
  return data;
}

export interface DraftOutlineResponse {
  ok: boolean;
  attempts: number;
  issues: string[];
  /** The last draft as outline text, or null when no draft had the right shape. */
  outline: string | null;
  model: string;
  /** Short hash of the guide the model was given. */
  guideVersion: string;
  seconds: number;
}

/** Brief → outline: the model drafts an outline from the person's own words. */
export async function draftOutline(brief: string): Promise<DraftOutlineResponse> {
  const response = await fetch('/api/outline-agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ brief }),
  });
  return json<DraftOutlineResponse>(response);
}
