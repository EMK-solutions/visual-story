'use client';

import { useMemo } from 'react';
import { ScriptError, compileScript, storylineOutline, type Project } from '@visual-flow/story-core';

export type Compiled =
  | { ok: true; project: Project; script: unknown; key: string; summary: string }
  | { ok: false; issues: string[] };

/** Compile the editor's text on every change. `key` changes with the text, so playback restarts. */
export function useCompiled(text: string): Compiled {
  return useMemo(() => {
    if (text.trim() === '') return { ok: false, issues: ['Paste a script, open one from the list, or generate one.'] };
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch (error) {
      return { ok: false, issues: [`Not valid JSON: ${error instanceof Error ? error.message : String(error)}`] };
    }
    try {
      const project = compileScript(value);
      const outline = storylineOutline(project);
      const beats = outline.scenes.reduce((sum, scene) => sum + scene.beats.length, 0);
      return {
        ok: true,
        project,
        script: value,
        key: hash(text),
        summary: `${outline.scenes.length} scenes · ${beats} beats · ${outline.durationSeconds.toFixed(1)} s`,
      };
    } catch (error) {
      return { ok: false, issues: error instanceof ScriptError ? error.issues : [String(error)] };
    }
  }, [text]);
}

/** A short key of a text, the same for the same text. */
export function hash(text: string): string {
  let value = 0;
  for (let index = 0; index < text.length; index += 1) value = (value * 31 + text.charCodeAt(index)) | 0;
  return `${text.length}-${value}`;
}
