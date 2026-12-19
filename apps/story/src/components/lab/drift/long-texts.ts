/**
 * The long-text fixture of the drift check (TM P6.8): a v3 answer whose titles shrink to their floor, whose labels in
 * panels shrink and are cut, and whose bodies are cut or take their wrapped height. No React; doc: `story/text-and-fonts.md`.
 */
import { assembleFreeStory } from '@visual-flow/story-core';
import type { FreeSegment, Project } from '@visual-flow/story-core';
import type { LayoutSource } from '@/lib/measure/measured-layout';
import { FRAME_AREA_STORIES } from '../../frame-area-demos';
import type { FrameAreaId } from '../../frame-area-demos';
import { LONG_TEXTS_FIXTURE } from '../../long-texts-fixture';

export const LONG_TEXTS_ID = 'tm-long-texts';
export const LONG_TEXTS_LABEL = 'Long texts (fixture)';

/** A story the drift check runs: one of the twelve reference stories, or the fixture. */
export type DriftStoryId = FrameAreaId | typeof LONG_TEXTS_ID;

/** The name of a story in the drift check's status and report. */
export function driftLabel(id: DriftStoryId): string {
  return id === LONG_TEXTS_ID ? LONG_TEXTS_LABEL : FRAME_AREA_STORIES[id].label;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const isSegment = (value: unknown): value is FreeSegment => isRecord(value) && typeof value.id === 'string' && typeof value.text === 'string';

function isFixture(value: unknown): value is { id: string; segments: FreeSegment[]; answer: Record<string, unknown> } {
  return isRecord(value) && typeof value.id === 'string' && Array.isArray(value.segments) && value.segments.every(isSegment) && isRecord(value.answer);
}

/** The fixture's answer, segments and id, as the browser lays it out again. */
export function longTextsSource(): LayoutSource {
  const value: unknown = LONG_TEXTS_FIXTURE;
  if (!isFixture(value)) throw new Error('long-texts.json is malformed');
  return { answer: value.answer, segments: value.segments.map(({ id, text }) => ({ id, text })), id: value.id };
}

/** The fixture assembled with the estimate: its stored layout, as the server would store it. */
export function longTextsStored(): Project {
  const source = longTextsSource();
  const result = assembleFreeStory(source.answer, source.segments, source.id);
  if (result.project === null) throw new Error(`The long-text fixture did not assemble: ${result.faults.join(' ')}`);
  return result.project;
}
