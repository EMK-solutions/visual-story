'use client';

import { useState, type ChangeEvent } from 'react';
import { isSceneLine } from '@visual-flow/story-core';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { HAS_SCENES } from './draft-words';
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
  /** Opens the page where a script without scene titles is divided. */
  onSplit?: (text: string) => void;
}

const NO_SCRIPT = 'Paste a script first.';
/** Trimmed, as the words of a scene are: also behind a no-break space or a byte order mark. */
const hasSceneLines = (text: string): boolean => text.split(/[\r\n\u2028\u2029]/).some((line) => isSceneLine(line.trim()));

/** Texts copied from a web page or a document can have such signs before a `#` or `>`; the engine only knows spaces and tabs there. */
const withPlainStarts = (text: string): string => text.replace(/^[^\S\r\n\u2028\u2029]+(?=[#>])/gm, '');

const readFile = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });

/** Reads the text of the box into scenes, and a file into the box; `divide` opens the page that makes scenes of it; `problems` says why it refused. */
export function useScriptReader({ scenes, update, text, onText, onImported, onSplit }: ScriptReaderInput) {
  const [problems, setProblems] = useState<string[]>([]);

  const read = () => {
    if (text.trim() === '') return setProblems([NO_SCRIPT]);
    const answer = importScenes(withPlainStarts(text), scenes);
    if (answer.kind === 'cancelled') return;
    if (answer.kind === 'refused') return setProblems(answer.problems);
    update(() => answer.scenes);
    setProblems([]);
    onText('');
    onImported(answer.notices);
  };

  const divide = () => {
    if (text.trim() === '') return setProblems([NO_SCRIPT]);
    if (hasSceneLines(text)) return setProblems([HAS_SCENES]);
    setProblems([]);
    onSplit?.(text);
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
  return { problems, read, divide, openFile };
}
