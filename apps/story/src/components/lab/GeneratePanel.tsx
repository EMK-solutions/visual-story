'use client';

import { useState } from 'react';
import { generate, type GenerateResponse } from './lab-api';

/** Intent in, script out: the local model writes the script from the authoring guide. */
export function GeneratePanel({ onScript }: { onScript: (text: string, intent: string) => void }) {
  const [intent, setIntent] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setStatus('Generating… a local model can take a minute.');
    try {
      const result: GenerateResponse = await generate(intent);
      const tries = `${result.attempts} attempt${result.attempts === 1 ? '' : 's'}`;
      setStatus(
        result.ok
          ? `${result.model}: playable script in ${tries}, ${result.seconds} s.`
          : `${result.model}: no playable script after ${tries}. The last one is in the editor with its issues.`,
      );
      if (result.script != null) onScript(JSON.stringify(result.script, null, 2), intent);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Intent</h2>
      <textarea
        aria-label="Intent"
        value={intent}
        onChange={(event) => setIntent(event.target.value)}
        rows={3}
        placeholder="Three priorities for Q4, then zoom into the first one"
        className="rounded-md border border-slate-300 bg-white p-2 text-sm"
      />
      <button
        type="button"
        disabled={busy || intent.trim().length < 3}
        onClick={run}
        className="self-start rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
      >
        {busy ? 'Generating…' : 'Generate'}
      </button>
      {status ? (
        <p role="status" className="text-xs text-slate-600">
          {status}
        </p>
      ) : null}
    </section>
  );
}
