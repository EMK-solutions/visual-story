import { z } from 'zod';
import { resolveTimeline } from '../timeline';
import type { HoldSegment, Project, ProjectVoice, TimelineSegment } from '../types';
import { arrivingItems } from './arrivals';
import { lastMove, voiceBlocks } from './retime';
import { lineWords } from './word-units';

const seconds = z.number().finite().min(0);

const voiceWord = z.object({ index: z.number().int().min(0), startSeconds: seconds, endSeconds: seconds });

const voiceCue = z.object({ elementId: z.string().min(1), startSeconds: seconds, endSeconds: seconds });

const voiceBeat = z
  .object({ beatId: z.string().min(1), startSeconds: seconds, words: z.array(voiceWord).optional(), cues: z.array(voiceCue).optional() })
  .superRefine(({ words = [], cues = [], startSeconds }, context) => {
    words.forEach((word, index) => {
      const issue = (message: string): void => {
        context.addIssue({ code: 'custom', message, path: ['words', index] });
      };
      const before = words[index - 1];
      if (word.endSeconds < word.startSeconds) issue('a word cannot end before it starts');
      if (before && word.index <= before.index) issue('word indexes must rise');
      if (before && word.startSeconds < before.endSeconds) issue('a word cannot start before the one before it ends');
    });
    cues.forEach((cue, index) => {
      const issue = (message: string): void => {
        context.addIssue({ code: 'custom', message, path: ['cues', index] });
      };
      if (cue.endSeconds < cue.startSeconds) issue('a cue cannot end before it starts');
      if (cue.startSeconds < startSeconds) issue('a cue cannot start before its beat');
      if (cues.findIndex(({ elementId }) => elementId === cue.elementId) < index) issue(`element "${cue.elementId}" has two cues in one beat`);
    });
  });

export const projectVoiceSchema: z.ZodType<ProjectVoice> = z
  .object({ durationSeconds: seconds, beats: z.array(voiceBeat) })
  .superRefine(({ beats, durationSeconds }, context) => {
    beats.forEach((beat, index) => {
      const issue = (message: string): void => {
        context.addIssue({ code: 'custom', message, path: ['beats', index, 'startSeconds'] });
      };
      const before = beats[index - 1];
      if (before && beat.startSeconds < before.startSeconds) issue('starts of beats must not go down');
      if (beat.startSeconds > durationSeconds) issue('a beat must start within the sound');
    });
  });

/** The project on estimated time. The same object when it has no voice. */
export function withoutVoice(project: Project): Project {
  if (!project.voice) return project;
  const { voice: _voice, ...rest } = project;
  return rest;
}

/** What in the voice does not fit the story. The story itself must be valid. */
export function voiceIssues(project: Project): string[] {
  if (!project.voice) return [];
  const texts = new Map(project.speech.segments.map((segment) => [segment.id, segment.text]));
  const { segments } = resolveTimeline(withoutVoice(project));
  const holds = segments.filter((segment): segment is HoldSegment => segment.kind === 'hold');
  const positions = new Map(holds.map((hold, index) => [hold.beatId, index]));
  const beatIds = new Set(Object.values(project.story.scenes).flatMap((scene) => scene.beats.map((beat) => beat.id)));
  const issues: string[] = [];
  const seen = new Set<string>();
  let last = -1;
  for (const { beatId, words = [] } of project.voice.beats) {
    const position = positions.get(beatId);
    if (position === undefined) {
      issues.push(`voice: ${beatIds.has(beatId) ? `beat "${beatId}" joins two scenes and has no time of its own` : `unknown beat "${beatId}"`}`);
      continue;
    }
    if (seen.has(beatId)) issues.push(`voice: beat "${beatId}" is listed twice`);
    else if (position < last) issues.push(`voice: beat "${beatId}" is out of playing order`);
    seen.add(beatId);
    last = Math.max(last, position);
    const count = lineWords(texts.get(holds[position].speechSegmentId) ?? '').length;
    for (const { index } of words) {
      if (index >= count) issues.push(`voice: beat "${beatId}" has no word ${index}, its line has ${count}`);
    }
  }
  return [...issues, ...cueIssues(project, project.voice, segments)];
}

/** Cues of elements that do not arrive in the last move of their beat. They would have no effect. */
function cueIssues(project: Project, voice: ProjectVoice, segments: readonly TimelineSegment[]): string[] {
  const known = new Set(project.story.elements.map((element) => element.id));
  const cuesOf = new Map(voice.beats.map(({ beatId, cues = [] }) => [beatId, cues]));
  const blocks = voiceBlocks(segments, voice);
  return blocks.flatMap((block, index) => {
    const { beatId } = block.hold;
    const cues = cuesOf.get(beatId) ?? [];
    if (cues.length === 0) return [];
    const move = lastMove(block);
    const before = blocks[index - 1];
    const items = new Set(move && before ? arrivingItems(project, move, before.hold.snapshotId).map((element) => element.id) : []);
    return cues
      .filter(({ elementId }) => !items.has(elementId))
      .map(({ elementId }) => `voice: beat "${beatId}" has a cue for ${known.has(elementId) ? `"${elementId}", which is not new in its picture` : `unknown element "${elementId}"`}`);
  });
}
