'use client';

import { useState, type ChangeEvent } from 'react';
import { importScenes } from './import-scenes';
import { PAGE_BUTTON } from './page-field';
import type { ScenesUpdate } from './scene-list';
import type { StoryboardScene } from '@/lib/storyboard-doc';

export const SCRIPT_FILE_LIMIT = 200_000;

const readFile = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });

export interface ScriptImportProps {
  scenes: StoryboardScene[];
  update: ScenesUpdate;
  /** After the script was read in, with what to say about it. */
  onImported: (notices: string[]) => void;
}

/** Shown in the empty box. */
const FORMAT = '# Title of a scene\n> what the picture shows\nThe words to say.';

/** Reads a whole script, pasted or from a file, into scenes. */
export function ScriptImport({ scenes, update, onImported }: ScriptImportProps) {
  const [text, setText] = useState('');
  const [problems, setProblems] = useState<string[]>([]);

  const read = () => {
    if (text.trim() === '') return setProblems(['Paste a script first.']);
    const answer = importScenes(text, scenes);
    if (answer.kind === 'cancelled') return;
    if (answer.kind === 'refused') return setProblems(answer.problems);
    update(() => answer.scenes);
    setProblems([]);
    setText('');
    onImported(answer.notices);
  };

  const open = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > SCRIPT_FILE_LIMIT) return setProblems(['This file is too large for a script.']);
    try {
      setText((await readFile(file)).replace(/\r\n/g, '\n'));
      setProblems([]);
    } catch {
      setProblems(['This file could not be read.']);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <textarea aria-label="Script text" rows={8} placeholder={FORMAT} value={text} onChange={(event) => setText(event.target.value)} className="w-full rounded-md border border-slate-400 bg-white px-3 py-2 font-mono text-[13px] placeholder:text-slate-500" />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={read} className={PAGE_BUTTON}>
          Read into scenes
        </button>
        <label className="text-sm text-slate-700">
          Open a file
          <input type="file" accept=".md,.txt,text/markdown,text/plain" onChange={open} className="ml-2 text-sm" />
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
