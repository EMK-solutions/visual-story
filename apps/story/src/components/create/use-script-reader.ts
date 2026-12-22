'use client';

import { useState, type ChangeEvent } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { importScenes } from './import-scenes';
import type { ScenesUpdate } from './scene-list';

export const SCRIPT_FILE_LIMIT = 200_000;

export interface ScriptReaderInput {
  scenes: StoryboardScene[];
  update: ScenesUpdate;
  text: string;
  onText: (text: string) => void;
  /** After the script was read in, with what to say about it. */
  onImported: (notices: string[]) => void;
}

const readFile = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });

/** Reads the text of the box into scenes, and a file into the box; `problems` says why it refused. */
export function useScriptReader({ scenes, update, text, onText, onImported }: ScriptReaderInput) {
  const [problems, setProblems] = useState<string[]>([]);

  const read = () => {
    if (text.trim() === '') return setProblems(['Paste a script first.']);
    const answer = importScenes(text, scenes);
    if (answer.kind === 'cancelled') return;
    if (answer.kind === 'refused') return setProblems(answer.problems);
    update(() => answer.scenes);
    setProblems([]);
    onText('');
    onImported(answer.notices);
  };

  const openFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > SCRIPT_FILE_LIMIT) return setProblems(['This file is too large for a script.']);
    try {
      onText((await readFile(file)).replace(/\r\n/g, '\n'));
      setProblems([]);
    } catch {
      setProblems(['This file could not be read.']);
    }
  };
  return { problems, read, openFile };
}
