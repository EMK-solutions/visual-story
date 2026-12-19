'use client';

import { useState, type ChangeEvent } from 'react';
import { importScenes } from './import-scenes';
import type { ScenesUpdate } from './ScenesStep';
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
  /** Said under the toolbar after an import. */
  onNotices: (notices: string[]) => void;
}

const BUTTON = 'rounded-md border border-slate-300 px-3 py-1 text-sm';

export function ScriptImport({ scenes, update, onNotices }: ScriptImportProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState('');
  const [problems, setProblems] = useState<string[]>([]);

  const read = () => {
    if (text.trim() === '') return setProblems(['Paste a script first.']);
    const answer = importScenes(text, scenes);
    if (answer.kind === 'cancelled') return;
    if (answer.kind === 'refused') return setProblems(answer.problems);
    update(() => answer.scenes);
    onNotices(answer.notices);
    setProblems([]);
    setText('');
    setIsOpen(false);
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
    <div className="flex flex-col items-start gap-2">
      <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen((value) => !value)} className={BUTTON}>
        Paste a whole script
      </button>
      {isOpen ? (
        <div className="flex flex-col gap-2 self-stretch rounded-md border border-slate-200 p-3">
          <textarea aria-label="Script text" rows={8} value={text} onChange={(event) => setText(event.target.value)} className="w-full rounded-md border border-slate-300 px-2 py-1 font-mono text-xs" />
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-slate-600">
              Open a file
              <input type="file" accept=".md,.txt,text/markdown,text/plain" onChange={open} className="ml-2 text-xs" />
            </label>
            <button type="button" onClick={read} className={BUTTON}>
              Read into scenes
            </button>
          </div>
          {problems.length > 0 ? (
            <ul role="alert" className="list-disc pl-5 text-xs text-red-700">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
