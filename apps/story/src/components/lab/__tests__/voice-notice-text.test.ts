import type { LineReport } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import type { StoryChange } from '@/lib/voice-change';
import { voiceNotice } from '../voice-notice-text';

const record = { service: 's', lines: [], transcript: { words: [], durationSeconds: 1 } };
const saved = { hasSound: true, record, isLoading: false, isLoadFailed: false, busy: false };
const fits = { change: null, isUnmatched: false, match: null };

const changed = (change: StoryChange) => voiceNotice('a', saved, { ...fits, change });
const line = (number: number, status: LineReport['status'], text: string): LineReport => ({ beatId: `b${number}`, number, status, text });
const heard = (...lines: LineReport[]) => voiceNotice('a', saved, { ...fits, match: { voice: { durationSeconds: 1, beats: [] }, lines } });

describe('voiceNotice', () => {
  it('says nothing when the voice plays, and while it loads', () => {
    expect(voiceNotice('a', saved, fits)).toBeNull();
    expect(voiceNotice('a', { ...saved, hasSound: false, record: null, isLoading: true }, fits)).toBeNull();
  });

  it.each([
    ['no recording', { ...saved, hasSound: false, record: null }, fits, 'Record my voice'],
    ['not transcribed', { ...saved, record: null }, fits, 'Open 4 · Voice'],
    ['not loaded', { ...saved, hasSound: false, record: null, isLoadFailed: true }, fits, 'Open 4 · Voice'],
    ['story changed', saved, { ...fits, change: { kind: 'lines' as const, numbers: [3] } }, 'Open 4 · Voice'],
    ['does not fit', saved, { ...fits, isUnmatched: true }, 'Open 4 · Voice'],
  ])('explains: %s', (_case, state, voice, button) => {
    const notice = voiceNotice('a', state, voice);
    expect(notice?.button).toBe(button);
    expect(notice?.text).not.toBe('');
    expect(notice?.kind).toBe('no-voice');
  });

  it('says that the transcription runs, with nothing to press', () => {
    const expected = { kind: 'no-voice', text: 'Transcribing your recording…' };
    expect(voiceNotice('a', { ...saved, record: null, busy: true }, fits)).toEqual(expected);
    expect(voiceNotice('a', { ...saved, hasSound: false, record: null, busy: true }, fits)).toEqual(expected);
  });

  it('has no button for an unsaved story', () => {
    expect(voiceNotice(null, saved, fits)?.button).toBeUndefined();
  });
});

describe('voiceNotice for a changed story', () => {
  it.each([
    [[3], 'Line 3 changed since the recording, so the story plays on estimated time.'],
    [[3, 5], 'Lines 3 and 5 changed since the recording, so the story plays on estimated time.'],
    [[1, 3, 5], 'Lines 1, 3 and 5 changed since the recording, so the story plays on estimated time.'],
  ])('names the lines %j, and offers to match again', (numbers, text) => {
    expect(changed({ kind: 'lines', numbers })).toMatchObject({ text, canMatchAgain: true, button: 'Open 4 · Voice' });
  });

  it('gives both counts when lines came or went', () => {
    expect(changed({ kind: 'count', before: 12, now: 13 })).toMatchObject({
      text: 'The story had 12 lines when you recorded it and has 13 now, so it plays on estimated time.',
      canMatchAgain: true,
    });
    expect(changed({ kind: 'count', before: 1, now: 2 })?.text).toContain('had 1 line when');
  });

  it('asks for a new recording, not for another match, when nothing fits', () => {
    const notice = voiceNotice('a', saved, { ...fits, isUnmatched: true });
    expect(notice?.text).toBe('The recording does not fit this story. Record it again.');
    expect(notice?.canMatchAgain).toBeUndefined();
  });
});

describe('voiceNotice for lines that were not heard', () => {
  it('says nothing when every line was heard', () => {
    expect(heard(line(1, 'found', 'All good.'))).toBeNull();
  });

  it('is information, because the voice plays', () => {
    expect(heard(line(4, 'found', 'All good.'), line(5, 'missing', 'Find similar images.'))).toEqual({
      kind: 'info',
      text: 'Not heard in the recording: 5 · Find similar images. Its picture shows between its neighbours.',
    });
  });

  it('lists several, and keeps the ones heard in part apart', () => {
    const notice = heard(line(2, 'missing', 'What is it?'), line(3, 'weak', 'Find images.'), line(5, 'missing', 'Find films?'), line(6, 'weak', 'See them all, then pick.'));
    expect(notice?.text).toBe(
      'Not heard in the recording: 2 · What is it?; 5 · Find films? Their pictures show between their neighbours.\nOnly partly heard: 3 · Find images; 6 · See them all, then pick.',
    );
  });

  it('quotes only the start of a long line', () => {
    expect(heard(line(4, 'weak', 'One two three four five six seven eight nine ten.'))?.text).toBe('Only partly heard: 4 · One two three four five six seven eight …');
  });
});
