import { DEMO_FRAME, VERTICAL_FRAME, parseProject, type Frame, type Project, type ThemePresetId } from '@visual-flow/story-core';
import splitContent from '../../frame-areas/speaker/speaker-split-content.project.json';
import splitCorner from '../../frame-areas/speaker/speaker-split-corner.project.json';
import openClose from '../../frame-areas/speaker/speaker-open-close.project.json';
import overCamera from '../../frame-areas/speaker/speaker-over-camera.project.json';
import vertical from '../../frame-areas/speaker/speaker-vertical.project.json';
import { isFrameAreaId, type FrameAreaId } from './frame-area-demos';

/**
 * The test projects of the room for a speaker (RS P2): stories written by hand whose pictures share the output with a
 * speaker, compiled by `scripts/frame-areas.ts` from `frame-areas/speaker/`. No React, no Node: the player and the
 * server read it.
 */
export const SPEAKER_IDS = ['speaker-split-content', 'speaker-split-corner', 'speaker-open-close', 'speaker-over-camera', 'speaker-vertical'] as const;
export type SpeakerId = (typeof SPEAKER_IDS)[number];

export interface SpeakerStory {
  /** The story's name in the player: the layouts it shows. */
  label: string;
  /** The shape it is laid out for. */
  frame: Frame;
  theme: ThemePresetId;
}

export const SPEAKER_STORIES: Readonly<Record<SpeakerId, SpeakerStory>> = {
  'speaker-split-content': { label: 'Speaker beside, then content only', frame: DEMO_FRAME, theme: 'midnight' },
  'speaker-split-corner': { label: 'Speaker moves into a corner', frame: DEMO_FRAME, theme: 'daylight' },
  'speaker-open-close': { label: 'Opens and closes with the speaker', frame: DEMO_FRAME, theme: 'ocean' },
  'speaker-over-camera': { label: 'Speaker in a corner, camera moves', frame: DEMO_FRAME, theme: 'slate' },
  'speaker-vertical': { label: 'Vertical, with a speaker', frame: VERTICAL_FRAME, theme: 'sunset' },
};

const SPEAKER_PROJECTS: Readonly<Record<SpeakerId, unknown>> = {
  'speaker-split-content': splitContent,
  'speaker-split-corner': splitCorner,
  'speaker-open-close': openClose,
  'speaker-over-camera': overCamera,
  'speaker-vertical': vertical,
};

export const isSpeakerId = (id: string): id is SpeakerId => (SPEAKER_IDS as readonly string[]).includes(id);

/** A speaker story, as the player shows it. */
export function speakerStory(id: SpeakerId): Project {
  return parseProject(SPEAKER_PROJECTS[id]);
}

/** Stories whose answer is kept by hand: the browser can lay them out again. */
export type HandAnswerId = FrameAreaId | SpeakerId;
export const isHandAnswerId = (id: string): id is HandAnswerId => isFrameAreaId(id) || isSpeakerId(id);
