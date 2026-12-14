import type { LineReport } from '@visual-flow/story-core';
import type { StoryChange } from '@/lib/voice-change';
import type { LabVoice } from './use-lab-voice';
import type { SavedVoice } from './use-saved-voice';

export interface VoiceNoticeText {
  /** `no-voice`: the story plays without the recording. `info`: it plays with it, but some lines were not heard. */
  kind: 'no-voice' | 'info';
  /** One sentence or more; each kind of unheard line has a row of its own. */
  text: string;
  /** Words of the button that opens the voice section. Omitted: no button. */
  button?: string;
  /** Offer to match the recording with the story as it is now. */
  canMatchAgain?: boolean;
}

type Saved = Pick<SavedVoice, 'hasSound' | 'record' | 'isLoading' | 'isLoadFailed' | 'busy' | 'origin'>;
type Voice = Pick<LabVoice, 'change' | 'isUnmatched' | 'match'>;

const OPEN = 'Open 4 · Voice';
/** Where the voice of a script is made. */
const AT_START = 'in 1 · Start, Use my script.';
/** A line is quoted only so far that its reader knows which one it is. */
const MAX_QUOTED_WORDS = 8;

const noVoice = (text: string, more: Pick<VoiceNoticeText, 'button' | 'canMatchAgain'> = {}): VoiceNoticeText => ({ kind: 'no-voice', text, ...more });

/** Why the Play tab has no voice, or which lines it did not hear, and what to do about it. `null` when there is nothing to say. */
export function voiceNotice(name: string | null, saved: Saved, voice: Voice): VoiceNoticeText | null {
  if (name === null) return noVoice('No voice: save the story first (3 · Script), then record it in 4 · Voice.');
  if (saved.isLoading) return null;
  if (saved.isLoadFailed) return noVoice('No voice: the recording could not be loaded.', { button: OPEN });
  if (!saved.record && saved.busy) return noVoice('Transcribing your recording…');
  if (!saved.hasSound) return noVoice('No voice yet, so this plays without sound. Press Record, read the lines, press Stop, then Transcribe.', { button: 'Record my voice' });
  const isGenerated = saved.origin.source === 'generated';
  if (!saved.record && isGenerated) return noVoice(`No voice yet: the voice is saved, but its words have no times. Find the times ${AT_START}`);
  if (!saved.record) return noVoice('No voice yet: the recording is saved, but not transcribed. Press Transcribe.', { button: OPEN });
  if (voice.change) return noVoice(changeText(voice.change, isGenerated), { button: OPEN, canMatchAgain: true });
  if (voice.isUnmatched && isGenerated) return noVoice(`The voice does not fit this story. Make it again ${AT_START}`);
  if (voice.isUnmatched) return noVoice('The recording does not fit this story. Record it again.', { button: OPEN });
  const text = unheardText(voice.match?.lines ?? [], isGenerated);
  return text === '' ? null : { kind: 'info', text };
}

function changeText(change: StoryChange, isGenerated: boolean): string {
  if (change.kind === 'count') {
    return `The story had ${change.before} ${change.before === 1 ? 'line' : 'lines'} when ${isGenerated ? 'the voice was made' : 'you recorded it'} and has ${change.now} now, so it plays on estimated time.`;
  }
  const { numbers } = change;
  return `${numbers.length === 1 ? 'Line' : 'Lines'} ${listed(numbers)} changed since ${isGenerated ? 'the voice was made' : 'the recording'}, so the story plays on estimated time.`;
}

/** "3", "3 and 5", "1, 3 and 5" */
const listed = (numbers: readonly number[]): string => (numbers.length > 1 ? `${numbers.slice(0, -1).join(', ')} and ${numbers.at(-1)}` : numbers.join(''));

/** Where the pictures of the missing lines show. The picture of a further segment is on screen anyway. */
function picturesText(missing: readonly LineReport[]): string {
  const pictures = missing.filter((line) => !line.continues).map(({ number }) => number);
  if (pictures.length === 0) return '';
  const isOne = pictures.length === 1;
  const isAll = pictures.length === missing.length;
  if (isOne) return `${isAll ? 'Its picture' : `The picture of ${listed(pictures)}`} shows between its neighbours.`;
  return `${isAll ? 'Their pictures' : `The pictures of ${listed(pictures)}`} show between their neighbours.`;
}

function unheardText(lines: readonly LineReport[], isGenerated: boolean): string {
  const missing = lines.filter((line) => line.status === 'missing');
  const weak = lines.filter((line) => line.status === 'weak');
  return [
    ...(missing.length > 0 ? [`Not heard in the ${isGenerated ? 'voice' : 'recording'}: ${quoted(missing)} ${picturesText(missing)}`.trimEnd()] : []),
    ...(weak.length > 0 ? [`Only partly heard: ${quoted(weak)}`] : []),
  ].join('\n');
}

/** "5 · Find similar images; 7 · See what it finds." */
function quoted(lines: readonly LineReport[]): string {
  const list = lines.map(({ number, text }) => `${number} · ${shortened(text)}`).join('; ');
  return /[?!…]$/.test(list) ? list : `${list}.`;
}

function shortened(text: string): string {
  const words = text.trim().split(/\s+/);
  return words.length > MAX_QUOTED_WORDS ? `${words.slice(0, MAX_QUOTED_WORDS).join(' ')} …` : words.join(' ').replace(/[.;:,]+$/, '');
}
