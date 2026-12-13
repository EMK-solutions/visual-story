import { describe, expect, it } from 'vitest';
import { voiceNotice } from '../voice-notice-text';

const record = { service: 's', lines: [], transcript: { words: [], durationSeconds: 1 } };
const saved = { hasSound: true, record, isLoading: false, isLoadFailed: false };
const fits = { change: null, isUnmatched: false };

describe('voiceNotice', () => {
  it('says nothing when the voice plays, and while it loads', () => {
    expect(voiceNotice('a', saved, fits)).toBeNull();
    expect(voiceNotice('a', { ...saved, hasSound: false, record: null, isLoading: true }, fits)).toBeNull();
  });

  it.each([
    ['no recording', { ...saved, hasSound: false, record: null }, fits, 'Record my voice'],
    ['not transcribed', { ...saved, record: null }, fits, 'Open 4 · Voice'],
    ['not loaded', { ...saved, hasSound: false, record: null, isLoadFailed: true }, fits, 'Open 4 · Voice'],
    ['story changed', saved, { change: { kind: 'lines' as const, numbers: [3] }, isUnmatched: false }, 'Open 4 · Voice'],
    ['does not fit', saved, { change: null, isUnmatched: true }, 'Open 4 · Voice'],
  ])('explains: %s', (_case, state, voice, button) => {
    const notice = voiceNotice('a', state, voice);
    expect(notice?.button).toBe(button);
    expect(notice?.text).not.toBe('');
  });

  it('has no button for an unsaved story', () => {
    expect(voiceNotice(null, saved, fits)?.button).toBeUndefined();
  });
});
