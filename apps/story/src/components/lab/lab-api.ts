/** Browser calls to the lab's dev-only routes. Each throws with the route's `error` text. */

export interface GenerateResponse {
  ok: boolean;
  attempts: number;
  issues: string[];
  script: unknown;
  model: string;
  seconds: number;
}

async function json<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`);
  return data;
}

export async function fetchScriptNames(): Promise<string[]> {
  return (await json<{ names: string[] }>(await fetch('/api/scripts', { cache: 'no-store' }))).names;
}

export async function fetchScript(name: string): Promise<string> {
  const url = `/api/scripts?name=${encodeURIComponent(name)}`;
  return (await json<{ text: string }>(await fetch(url, { cache: 'no-store' }))).text;
}

export async function saveScript(name: string, text: string): Promise<void> {
  await json(await fetch('/api/scripts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, text }) }));
}

export async function generate(intent: string): Promise<GenerateResponse> {
  return json<GenerateResponse>(
    await fetch('/api/story-agent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ intent }) }),
  );
}
