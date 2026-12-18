'use client';

import { useState } from 'react';
import type { GalleryVersionSummary } from '@/lib/gallery-types';
import { authorAdded, inputChips, madeBy, type GenerationInput, type GuideNote, type PromptRecord } from '@/lib/generation-input';
import { fetchPrompt } from './gallery-api';

interface GivenPanelProps {
  patternId: string;
  version: GalleryVersionSummary;
  /** The pattern's words. */
  words: string;
  /** What this version's record differs in from the other versions' records. */
  differences: readonly string[];
}

const flat = (text: string): string => text.replace(/\s+/g, ' ').trim();

/**
 * "What the model was given": the script, the guide (core, parameters, the author's notes by scope), the model and
 * the run, and on request the exact prompt. Folded; its summary carries the chips and what this variant changes.
 */
export function GivenPanel({ patternId, version, words, differences }: GivenPanelProps) {
  const { input } = version;
  if (!input) {
    return (
      <p data-testid="given-panel" className="text-xs text-slate-500">
        What the model was given: no record (made before records were kept).
      </p>
    );
  }
  return (
    <details data-testid="given-panel" className="rounded-md border border-slate-200 px-3 py-2 text-sm">
      <summary className="cursor-pointer select-none">
        <span className="font-medium">{input.made === 'hand' ? 'How it was made' : 'What the model was given'}</span>
        {inputChips(input).map((chip) => (
          <span key={chip} className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">
            {chip}
          </span>
        ))}
        {differences.length > 0 ? <span className="ml-2 text-xs text-indigo-700">differs from the other versions in: {differences.join(', ')}</span> : null}
      </summary>
      <div className="mt-2 flex flex-col gap-3 text-slate-700">
        <ScriptPart input={input} words={words} />
        {input.guide ? <GuidePart guide={input.guide} added={authorAdded(input)} /> : null}
        <MadePart input={input} />
        {version.hasPrompt ? <PromptPart patternId={patternId} versionId={version.id} /> : null}
      </div>
    </details>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{title}</h4>
      {children}
    </section>
  );
}

function ScriptPart({ input, words }: { input: GenerationInput; words: string }) {
  const { segments } = input.script;
  const same = flat(segments.join(' ')) === flat(words);
  return (
    <Part title="Speech script">
      <p>
        {segments.length} segments, {same ? 'the words above' : 'words of its own'}.
      </p>
      {same ? null : (
        <ol className="ml-5 list-decimal">
          {segments.map((segment, index) => (
            <li key={index}>{segment}</li>
          ))}
        </ol>
      )}
    </Part>
  );
}

function GuidePart({ guide, added }: { guide: NonNullable<GenerationInput['guide']>; added: string }) {
  return (
    <Part title="Instructions guide">
      <p>
        Core, always included: <code>{guide.core}</code> · prompt version <code>{guide.version}</code>
      </p>
      <table className="mt-1 text-xs">
        <tbody>
          {guide.params.map((param) => (
            <tr key={param.name}>
              <td className="pr-3 font-medium">{param.name}</td>
              <td>{param.text === undefined ? `preset "${param.preset}"` : `own text (instead of "${param.preset}"): ${param.text}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1">
        <span className="font-medium">From the author:</span> {added === 'words only' ? 'nothing beyond the words: no style, scene or snapshot notes.' : added}
      </p>
      {guide.notes.length > 0 ? (
        <ul className="ml-4 list-disc">
          {guide.notes.map((note, index) => (
            <li key={index}>{noteLine(note)}</li>
          ))}
        </ul>
      ) : null}
    </Part>
  );
}

function noteLine(note: GuideNote): string {
  const where =
    note.scope === 'author'
      ? 'for every story'
      : note.scope === 'story'
        ? 'this story'
        : `${note.scope} "${note.target ?? '?'}"${note.segments && note.segments.length > 0 ? ` (s${note.segments[0]}–s${note.segments[note.segments.length - 1]})` : ''}`;
  return `${where}: ${note.text}`;
}

function MadePart({ input }: { input: GenerationInput }) {
  const { run, model } = input;
  const facts = [
    model ? `${madeBy(input)}, ${model.id}${model.provider ? ` via ${model.provider}` : ''}` : madeBy(input),
    ...(run ? [`${run.attempts} attempt${run.attempts === 1 ? '' : 's'}`, `${run.faults} fault${run.faults === 1 ? '' : 's'} left`] : []),
    ...(run && run.costUsd !== null ? [`$${run.costUsd.toFixed(4)}`] : []),
    ...(run && run.seconds > 0 ? [`${Math.round(run.seconds)} s`] : []),
    ...(run?.at ? [run.at.slice(0, 16).replace('T', ' ')] : []),
  ];
  return (
    <Part title={input.made === 'hand' ? 'Made' : 'Model and run'}>
      <p>{facts.join(' · ')}</p>
      {input.note ? <p>{input.note}</p> : null}
      {run?.file ? <p className="text-xs text-slate-500">Run file (not in git): {run.file}</p> : null}
    </Part>
  );
}

type PromptState = { state: 'closed' } | { state: 'loading' } | { state: 'ready'; prompt: PromptRecord } | { state: 'failed'; error: string };

/** The exact prompt, loaded on request: the system prompt (core and parameters composed) and the user message (script and notes). */
function PromptPart({ patternId, versionId }: { patternId: string; versionId: string }) {
  const [shown, setShown] = useState<PromptState>({ state: 'closed' });
  const load = () => {
    setShown({ state: 'loading' });
    fetchPrompt(patternId, versionId)
      .then((prompt) => setShown({ state: 'ready', prompt }))
      .catch((error: unknown) => setShown({ state: 'failed', error: error instanceof Error ? error.message : String(error) }));
  };
  return (
    <Part title="The prompt as the model read it">
      {shown.state === 'closed' ? (
        <button type="button" onClick={load} className="mt-1 rounded border border-slate-300 px-2 py-0.5 text-xs hover:bg-slate-50">
          Show the prompt
        </button>
      ) : null}
      {shown.state === 'loading' ? <p className="text-xs text-slate-500">Loading…</p> : null}
      {shown.state === 'failed' ? <p className="text-xs text-amber-800">{shown.error}</p> : null}
      {shown.state === 'ready' ? (
        <div className="mt-1 flex flex-col gap-2" data-testid="given-prompt">
          <PromptText title={`User message (${shown.prompt.user.length} characters)`} text={shown.prompt.user} isOpen />
          <PromptText title={`System prompt: the guide with its parameters (${shown.prompt.system.length} characters)`} text={shown.prompt.system} />
        </div>
      ) : null}
    </Part>
  );
}

function PromptText({ title, text, isOpen = false }: { title: string; text: string; isOpen?: boolean }) {
  return (
    <details open={isOpen}>
      <summary className="cursor-pointer text-xs font-medium">{title}</summary>
      <pre className="mt-1 max-h-96 overflow-auto rounded bg-slate-50 p-2 text-xs whitespace-pre-wrap">{text}</pre>
    </details>
  );
}
