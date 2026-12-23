/**
 * The fixtures of the drift check: the long-text fixture (TM P6.8), a v3 answer whose titles shrink to their floor, whose
 * labels in panels shrink and are cut, and whose bodies are cut or take their wrapped height; and the panel-size fixture
 * (TM P8.12), whose panels size by their type in their cell. No React; doc: `story/text-and-fonts.md`.
 */
import { assembleFreeStory } from '@visual-flow/story-core';
import type { FreeSegment, Project } from '@visual-flow/story-core';
import type { LayoutSource } from '@/lib/measure/measured-layout';
import { FRAME_AREA_STORIES } from '../../frame-area-demos';
import type { FrameAreaId } from '../../frame-area-demos';
import { LONG_TEXTS_FIXTURE } from '../../long-texts-fixture';
import { PANEL_SIZES_FIXTURE } from '../../panel-sizes-fixture';
import { SPEAKER_STORIES, isSpeakerId } from '../../speaker-demos';
import type { SpeakerId } from '../../speaker-demos';

export const LONG_TEXTS_ID = 'tm-long-texts';
export const LONG_TEXTS_LABEL = 'Long texts (fixture)';
export const PANEL_SIZES_ID = 'tm-panel-sizes';
export const PANEL_SIZES_LABEL = 'Panel sizes (fixture)';

/** A fixture the drift check runs. */
export type DriftFixtureId = typeof LONG_TEXTS_ID | typeof PANEL_SIZES_ID;

/** A story the drift check runs: one of the twelve reference stories, a story with a speaker, or a fixture. */
export type DriftStoryId = FrameAreaId | SpeakerId | DriftFixtureId;

const FIXTURES: Readonly<Record<DriftFixtureId, { label: string; file: string; value: unknown }>> = {
  [LONG_TEXTS_ID]: { label: LONG_TEXTS_LABEL, file: 'long-texts.json', value: LONG_TEXTS_FIXTURE },
  [PANEL_SIZES_ID]: { label: PANEL_SIZES_LABEL, file: 'panel-sizes.json', value: PANEL_SIZES_FIXTURE },
};

export const isDriftFixture = (id: DriftStoryId): id is DriftFixtureId => id === LONG_TEXTS_ID || id === PANEL_SIZES_ID;

/** The name of a story in the drift check's status and report. */
export function driftLabel(id: DriftStoryId): string {
  if (isDriftFixture(id)) return FIXTURES[id].label;
  return isSpeakerId(id) ? SPEAKER_STORIES[id].label : FRAME_AREA_STORIES[id].label;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const isSegment = (value: unknown): value is FreeSegment => isRecord(value) && typeof value.id === 'string' && typeof value.text === 'string';

function isFixture(value: unknown): value is { id: string; segments: FreeSegment[]; answer: Record<string, unknown> } {
  return isRecord(value) && typeof value.id === 'string' && Array.isArray(value.segments) && value.segments.every(isSegment) && isRecord(value.answer);
}

/** A fixture's answer, segments and id, as the browser lays it out again. */
export function fixtureSource(id: DriftFixtureId): LayoutSource {
  const { file, value } = FIXTURES[id];
  if (!isFixture(value)) throw new Error(`${file} is malformed`);
  return { answer: value.answer, segments: value.segments.map(({ id: segment, text }) => ({ id: segment, text })), id: value.id };
}

/** A fixture assembled with the estimate: its stored layout, as the server would store it. */
export function fixtureStored(id: DriftFixtureId): Project {
  const source = fixtureSource(id);
  const result = assembleFreeStory(source.answer, source.segments, source.id);
  if (result.project === null) throw new Error(`The fixture ${FIXTURES[id].file} did not assemble: ${result.faults.join(' ')}`);
  return result.project;
}

/** The long-text fixture's answer, segments and id. */
export const longTextsSource = (): LayoutSource => fixtureSource(LONG_TEXTS_ID);

/** The long-text fixture assembled with the estimate. */
export const longTextsStored = (): Project => fixtureStored(LONG_TEXTS_ID);
