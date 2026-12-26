'use client';

import { useId, type RefObject } from 'react';
import { SPLIT, SPLIT_HINT } from './draft-words';
import { PAGE_BUTTON } from './page-field';
import { useScriptReader, type ScriptReaderInput } from './use-script-reader';

export interface ScriptSplitProps {
  button: RefObject<HTMLButtonElement | null>;
  /** Opens the page *Scenes from your script* with this text. */
  onSplit: (text: string) => void;
}

export interface ScriptImportProps extends Omit<ScriptReaderInput, 'onSplit'> {
  /** Left out: a script is only read in as it is. */
  split?: ScriptSplitProps;
}

/** Shown in the empty box. */
const FORMAT = '# Title of a scene\n> what the picture shows\nThe words to say.';

/** Reads a whole script, pasted or from a file, into scenes; one without scene titles can be divided on a page of its own. */
export function ScriptImport({ split, ...input }: ScriptImportProps) {
  const { text, onText } = input;
  const { problems, read, divide, openFile } = useScriptReader({ ...input, onSplit: split?.onSplit });
  const hint = useId();

  return (
    <div className="flex flex-col gap-2">
      <textarea aria-label="Script text" rows={8} placeholder={FORMAT} value={text} onChange={(event) => onText(event.target.value)} className="w-full rounded-md border border-slate-400 bg-white px-3 py-2 font-mono text-[13px] placeholder:text-slate-500" />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={read} className={PAGE_BUTTON}>
          Read into scenes
        </button>
        <label className="text-sm text-slate-700">
          Open a file
          <input type="file" accept=".md,.txt,text/markdown,text/plain" onChange={openFile} className="ml-2 text-sm" />
        </label>
      </div>
      {split === undefined ? null : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button ref={split.button} type="button" aria-describedby={hint} onClick={divide} className={PAGE_BUTTON}>
            {SPLIT}
          </button>
          <p id={hint} className="text-sm text-slate-600">
            {SPLIT_HINT}
          </p>
        </div>
      )}
      {problems.length > 0 ? (
        <ul role="alert" className="list-disc pl-5 text-sm text-red-700">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
