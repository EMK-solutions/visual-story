'use client';

import { PAGE_BUTTON } from './page-field';
import { useScriptReader, type ScriptReaderInput } from './use-script-reader';

export type ScriptImportProps = ScriptReaderInput;

/** Shown in the empty box. */
const FORMAT = '# Title of a scene\n> what the picture shows\nThe words to say.';

/** Reads a whole script, pasted or from a file, into scenes. */
export function ScriptImport(props: ScriptImportProps) {
  const { text, onText } = props;
  const { problems, read, openFile } = useScriptReader(props);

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
