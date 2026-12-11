'use client';

import { useCallback, useState } from 'react';
import { generate, type GenerateRequest, type GenerateResponse } from './lab-api';

export type GenerateSource = 'outline' | 'intent';

export interface ScriptGeneration {
  busy: boolean;
  /** The last status line, with the source it belongs to. */
  status: { from: GenerateSource; text: string } | null;
  /** Ask the model for a script; resolves with its response, or the error. Never throws. */
  run: (request: GenerateRequest) => Promise<GenerateResponse | Error>;
}

/** Script generation, shared by the outline and intent steps and the automatic run after a draft. */
export function useScriptGeneration(): ScriptGeneration {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<ScriptGeneration['status']>(null);

  const run = useCallback(async (request: GenerateRequest): Promise<GenerateResponse | Error> => {
    const from: GenerateSource = 'outline' in request ? 'outline' : 'intent';
    setBusy(true);
    setStatus({ from, text: 'Generating the script… a local model can take a minute.' });
    try {
      const result = await generate(request);
      setStatus({ from, text: statusText(result) });
      return result;
    } catch (error) {
      const failure = error instanceof Error ? error : new Error(String(error));
      setStatus({ from, text: failure.message });
      return failure;
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, status, run };
}

function statusText(result: GenerateResponse): string {
  const tries = `${result.attempts} attempt${result.attempts === 1 ? '' : 's'}`;
  if (result.fallback) {
    return `${result.model}: no playable script in ${tries}, so the editor has the outline's baseline script (it plays; layouts are defaults). The model's last issues: ${result.fallback.issues.join(' · ')}`;
  }
  if (result.ok) return `${result.model}: playable script in ${tries}, ${result.seconds} s.`;
  return `${result.model}: no playable script after ${tries}. The last one is in the editor; its issues: ${result.issues.join(' · ')}`;
}
