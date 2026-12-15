import { parseProject, ProjectValidationError, splitSegments, type Project } from '@visual-flow/story-core';
import type { FreeSegment } from './free-faults';

export { freeFaults, type FreeAttemptReport, type FreeSegment } from './free-faults';

/** The words as numbered segments `s1` to `sN`. */
export function freeSegments(words: string): FreeSegment[] {
  return splitSegments(words).map(({ text }, index) => ({ id: `s${index + 1}`, text }));
}

/** The user message: the guide, the numbered segments, and the faults of the last answer when there are some. */
export function freePrompt(guide: string, segments: readonly FreeSegment[], note?: string): string {
  const lines = segments.map(({ id, text }) => `${id}: ${text}`).join('\n');
  const parts = [guide.trim(), `## The script\n\nThere are ${segments.length} speech segments:\n\n${lines}`];
  if (note && note.trim() !== '') parts.push(freeNote(note));
  return parts.join('\n\n');
}

/** The follow-up message of a retry: the faults of the last answer, and the demand for the whole corrected JSON. */
export function freeNote(faults: string): string {
  return `## Faults of your last answer\n\n${faults.trim()}\n\nAnswer with the whole corrected JSON object, nothing else.`;
}

/** The message that asks for a revision after a designer looked at the drawn pictures of the answer. */
export function reviseNote(notes: string): string {
  return `## A designer looked at the pictures of your story\n\n${notes.trim()}\n\nRevise the story so that every note is fixed, keeping what works. Draw where a drawing shows the idea better than a card. Answer with the whole corrected JSON object, nothing else.`;
}

export type FreeAssembly = { ok: true; project: Project } | { ok: false; faults: string[] };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const KEYS = ['elements', 'snapshots', 'scenes', 'transitions'] as const;

/** The text of a model reply as a value: a code fence is stripped; null when it is not JSON. */
export function parseAnswer(text: string): unknown {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(trimmed);
  try {
    return JSON.parse(fenced?.[1] ?? trimmed);
  } catch {
    return null;
  }
}

function shapeFaults(answer: unknown): string[] {
  if (!isRecord(answer)) return ['The answer is not one JSON object.'];
  return KEYS.filter((key) => !Array.isArray(answer[key])).map((key) => `The answer has no "${key}" list.`);
}

/** Builds a schema-2 project around the model's answer and validates it. */
export function assembleFreeProject(answer: unknown, segments: readonly FreeSegment[], id: string): FreeAssembly {
  const faults = shapeFaults(answer);
  if (faults.length > 0 || !isRecord(answer)) return { ok: false, faults };
  const scenes = (answer.scenes as unknown[]).filter(isRecord);
  const icons = isRecord(answer.icons) && Object.keys(answer.icons).length > 0 ? { assets: { icons: answer.icons } } : {};
  try {
    const project = parseProject({
      schemaVersion: 2,
      frame: { aspectRatio: '16:9', designWidth: 1920, designHeight: 1080 },
      ...(isRecord(answer.palette) ? { theme: { palette: answer.palette } } : {}),
      ...icons,
      speech: { segments: segments.map(({ id: segmentId, text }) => ({ id: segmentId, text })) },
      story: {
        id,
        elements: answer.elements,
        snapshots: answer.snapshots,
        sceneIds: scenes.map((scene) => scene.id),
        scenes: Object.fromEntries(scenes.map((scene) => [String(scene.id), scene])),
        transitions: answer.transitions,
      },
    });
    return { ok: true, project };
  } catch (error) {
    if (error instanceof ProjectValidationError) return { ok: false, faults: error.issues.slice(0, 30).map((issue) => `Invalid project: ${issue}`) };
    return { ok: false, faults: ['The answer could not be read as a project.'] };
  }
}
