// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { captionAt, compileScript, resolveTimeline, storyLines, voiceTranscript, type Project } from '@visual-flow/story-core';
import { afterEach, describe, expect, it } from 'vitest';
import type { VoiceRecord } from '@/lib/voice-record';
import script from '../../../../scripts/uc-voice-001.script.json';
import { useLabVoice } from '../use-lab-voice';
import type { SavedVoice } from '../use-saved-voice';

const STORY = compileScript(script);
const LINES = storyLines(STORY).map((line) => line.text);
const recordOf = (set: string, lines = LINES): VoiceRecord => ({ service: 'test', lines, transcript: voiceTranscript(set) });
const RECORD = recordOf('voice-clean-read');

const savedWith = (record: VoiceRecord | null): SavedVoice => ({
  hasSound: true,
  sound: { url: 'blob:x' },
  record,
  origin: {},
  isLoading: false,
  isLoadFailed: false,
  busy: false,
  problem: null,
  reload: () => undefined,
  clearProblem: () => undefined,
  transcribe: async () => true,
  matchAgain: async () => undefined,
  remove: async () => undefined,
});
const play = (project: Project | null, record: VoiceRecord | null) =>
  renderHook((props: { project: Project | null; record: VoiceRecord | null }) => useLabVoice(props.project, savedWith(props.record)), {
    initialProps: { project, record },
  });

/** Two pictures, the first with `lines[0]`; a line break starts a further segment. */
const staying = (...lines: [string, string]): Project =>
  compileScript({
    id: 'stays',
    title: 'Stays',
    elements: ['One', 'Two'].map((text) => ({ id: text.toLowerCase(), content: { kind: 'text', text } })),
    scenes: [{ title: 'Only', steps: lines.map((line, index) => ({ verb: 'place', picture: { body: { layout: 'center', items: [index === 0 ? 'one' : 'two'] } }, lines: [line] })) }],
  });
/** A record of these segments, said one word every 0.4 s. */
const recordOfSegments = (segments: string[]): VoiceRecord => {
  const words = segments.join(' ').split(' ').map((text, index) => ({ text, startSeconds: index * 0.4, endSeconds: index * 0.4 + 0.4 }));
  return { service: 'test', lines: segments, transcript: { words, durationSeconds: words.length * 0.4 } };
};

const FIRST = LINES.find((line) => line !== '');
/** The story with another text in its first spoken line. */
const edited: Project = {
  ...STORY,
  speech: { ...STORY.speech, segments: STORY.speech.segments.map((segment) => (segment.text === FIRST ? { ...segment, text: 'Something else entirely?' } : segment)) },
};

afterEach(cleanup);

describe('useLabVoice', () => {
  it('plays the story as it is before there are words', () => {
    expect(play(STORY, null).result.current).toEqual({ project: STORY, match: null, change: null, isUnmatched: false });
    expect(play(null, RECORD).result.current).toEqual({ project: null, match: null, change: null, isUnmatched: false });
  });

  it('gives the voice to the played story, not to the compiled one', () => {
    const { result } = play(STORY, RECORD);
    expect(result.current.project?.voice).toBe(result.current.match?.voice);
    expect(result.current.match?.voice.beats.length).toBeGreaterThan(0);
    expect(result.current).toMatchObject({ change: null, isUnmatched: false });
    expect(STORY.voice).toBeUndefined();
  });

  it('matches again with a new record, and only then', () => {
    const { result, rerender } = play(STORY, RECORD);
    const first = result.current;
    rerender({ project: STORY, record: RECORD });
    expect(result.current).toBe(first);
    rerender({ project: STORY, record: recordOf('voice-pauses') });
    expect(result.current.project?.voice?.durationSeconds).not.toBe(first.project?.voice?.durationSeconds);
  });

  it('plays on estimated time once the story was edited, and on the voice when it is as before', () => {
    const { result, rerender } = play(STORY, RECORD);
    rerender({ project: edited, record: RECORD });
    expect(result.current).toEqual({ project: edited, match: null, change: { kind: 'lines', numbers: [1] }, isUnmatched: false });
    rerender({ project: STORY, record: RECORD });
    expect(result.current.project?.voice).toBeDefined();
  });

  it('fits a record of the segments of a picture that stays, also after one has moved to the next picture', () => {
    const record = recordOfSegments(['Sales went up.', 'Nobody expected that.', 'Here is why.']);
    const before = staying('Sales went up.\nNobody expected that.', 'Here is why.');
    const after = staying('Sales went up.', 'Nobody expected that.\nHere is why.');
    expect(storyLines(before).flatMap((line) => line.text || [])).toEqual(record.lines);
    const { result, rerender } = play(before, record);
    for (const [project, continued] of [[before, [false, true, false]], [after, [false, false, true]]] as const) {
      rerender({ project, record });
      expect(result.current).toMatchObject({ change: null, isUnmatched: false });
      expect(result.current.match?.lines.map((line) => line.status)).toEqual(['found', 'found', 'found']);
      expect(result.current.match?.lines.map((line) => line.continues ?? false)).toEqual(continued);
    }
  });

  it('matches a record whose lines are not known', () => {
    expect(play(STORY, recordOf('voice-clean-read', [])).result.current.match).not.toBeNull();
  });

  it('says so when nothing of the story was said', () => {
    const other: VoiceRecord = { ...RECORD, transcript: { durationSeconds: 2, words: [{ text: 'Banana', startSeconds: 0, endSeconds: 1 }] } };
    expect(play(STORY, other).result.current).toEqual({ project: STORY, match: null, change: null, isUnmatched: true });
  });

  it('AC-VOICE-004-1: a generated voice plays like the same recording', () => {
    const own = play(STORY, RECORD).result.current;
    const generated = play(STORY, { ...RECORD, source: 'generated', voice: 'Sulafat' }).result.current;
    expect(generated.match).toEqual(own.match);
    expect(generated.project).toEqual(own.project);
    expect(generated.change).toEqual(own.change);
    expect(generated.isUnmatched).toBe(own.isUnmatched);
    const timeline = (project: Project | null) => resolveTimeline(project!);
    expect(timeline(generated.project)).toEqual(timeline(own.project));
    const words = RECORD.transcript.words;
    expect(words.length).toBeGreaterThan(0);
    for (const word of words) {
      const middle = (word.startSeconds + word.endSeconds) / 2;
      expect(captionAt(generated.project!, middle)).toEqual(captionAt(own.project!, middle));
    }
  });
});
