import { hasSameWords, segmentTimes, splitSegments, type LineStatus } from '@visual-flow/story-core';
import type { SavedVoice } from './use-saved-voice';

export interface SegmentView {
  text: string;
  /** When it is spoken; null while there is no voice or its times do not fit the text. */
  time: { startSeconds: number; durationSeconds: number } | null;
  status: LineStatus | null;
}

/**
 * `none`: no voice. `untimed`: a sound without words. `ready`: the voice fits the text.
 * `changed`: the text has other words than the voice. `unmatched`: nothing of the text was heard.
 */
export type NarrationViewState = 'none' | 'untimed' | 'ready' | 'changed' | 'unmatched';

export interface NarrationView {
  state: NarrationViewState;
  segments: SegmentView[];
}

const NAME_WORDS = 6;
/** The longest name of a script is 64 characters (`SCRIPT_NAME`); room is kept for "-99". */
const NAME_MAX_LENGTH = 40;
const FALLBACK_NAME = 'script';

const withoutTimes = (texts: readonly string[]): SegmentView[] => texts.map((text) => ({ text, time: null, status: null }));

/** What the panel shows for this text and the voice saved under its name. */
export function narrationView(text: string, voice: Pick<SavedVoice, 'hasSound' | 'record'>): NarrationView {
  const texts = splitSegments(text).map((segment) => segment.text);
  const untimed = (state: NarrationViewState): NarrationView => ({ state, segments: withoutTimes(texts) });
  if (!voice.hasSound) return untimed('none');
  const { record } = voice;
  if (!record) return untimed('untimed');
  // An empty list of lines means they are not known: go on to the times.
  if (record.lines.length > 0 && !hasSameWords(record.lines.join(' '), texts.join(' '))) return untimed('changed');
  const times = segmentTimes(texts, record.transcript);
  if (!times) return untimed('unmatched');
  return {
    state: 'ready',
    segments: times.map((item) => ({
      text: item.text,
      time: { startSeconds: item.startSeconds, durationSeconds: item.endSeconds - item.startSeconds },
      status: item.status,
    })),
  };
}

function slugOf(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, NAME_MAX_LENGTH)
    .replace(/-+$/, '');
}

/** A name for a new script from its first words: `-2`, `-3`, … when it is taken; `script` when the words give nothing. */
export function narrationName(text: string, taken: readonly string[]): string {
  const base = slugOf(text.trim().split(/\s+/).slice(0, NAME_WORDS).join(' ')) || FALLBACK_NAME;
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let number = 2; ; number += 1) {
    const name = `${base}-${number}`;
    if (!used.has(name)) return name;
  }
}
