import { describe, expect, it } from 'vitest';
import { resolveTimeline } from '../timeline';
import type { Project, ProjectVoice, TimelineSegment } from '../types';
import { compileScript } from '../verbs/script';
import { storyLines } from '../voice/lines';
import { matchVoice } from '../voice/match';
import type { SpokenWord } from '../voice/transcript';
import { spokenLine, withVoice, withoutCues } from './voice-helpers';

const SECONDS_PER_WORD = 0.36;
const PAUSE_SECONDS = 0.5;
/** A long story takes under 0.1 s here; the CI machine is about five times slower. */
const TIMEOUT = 20_000;

/** Only the scripts: recordings in the same folder are never read. */
const FILES = import.meta.glob('../../../../apps/story/scripts/*.script.json', { eager: true, import: 'default' });
const SCRIPTS = Object.entries(FILES).map(([path, script]) => [/([^/]+)\.script\.json$/.exec(path)![1], script] as const);

/** A script for an earlier version of the engine may not compile any more. */
function compiled(script: unknown): Project | null {
  try {
    return compileScript(script);
  } catch {
    return null;
  }
}

/** Every line of the story, read as it is written. */
function inventedVoice(story: Project): ProjectVoice {
  const words: SpokenWord[] = [];
  for (const { text } of storyLines(story)) words.push(...spokenLine(text, (words.at(-1)?.endSeconds ?? 0) + PAUSE_SECONDS, SECONDS_PER_WORD));
  return matchVoice(story, { words, durationSeconds: words.at(-1)!.endSeconds + 1 })!.voice;
}

/** The segments of each listed beat: the moves into its picture, then its hold. */
function segmentsByBeat(project: Project): Map<string, TimelineSegment[]> {
  const listed = new Set(project.voice!.beats.map(({ beatId }) => beatId));
  const beats = new Map<string, TimelineSegment[]>();
  let open: TimelineSegment[] = [];
  for (const segment of resolveTimeline(project).segments) {
    open.push(segment);
    if (segment.kind !== 'hold' || !listed.has(segment.beatId)) continue;
    beats.set(segment.beatId, open);
    open = [];
  }
  return beats;
}

describe('every script of the story app, read by an invented voice', () => {
  it('is found', () => {
    expect(SCRIPTS.length).toBeGreaterThan(20);
    expect(SCRIPTS.filter(([, script]) => compiled(script)).length).toBeGreaterThan(20);
  }, TIMEOUT);

  it.each(SCRIPTS)('%s: a beat without cues plays as if there were no cues at all', (name, script) => {
    const story = compiled(script);
    if (!story) return;
    const voice = inventedVoice(story);
    const plain = segmentsByBeat(withVoice(story, withoutCues(voice)));
    const cued = segmentsByBeat(withVoice(story, voice));
    expect([...cued.keys()]).toEqual([...plain.keys()]);
    for (const { beatId, cues } of voice.beats) {
      if (cues) expect(cued.get(beatId), beatId).not.toEqual(plain.get(beatId));
      else expect(cued.get(beatId), beatId).toEqual(plain.get(beatId));
    }
    if (name.includes('map')) expect(voice.beats.filter(({ cues }) => cues)).toEqual([]);
  }, TIMEOUT);
});
