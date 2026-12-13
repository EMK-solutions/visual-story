import type { LabVoice } from './use-lab-voice';
import type { SavedVoice } from './use-saved-voice';

export interface VoiceNoticeText {
  text: string;
  /** Words of the button that opens the voice section. Omitted: no button. */
  button?: string;
}

type Saved = Pick<SavedVoice, 'hasSound' | 'record' | 'isLoading' | 'isLoadFailed'>;

/** Why the Play tab has no voice, and what to do about it. `null` when the voice plays, or is still loading. */
export function voiceNotice(name: string | null, saved: Saved, voice: Pick<LabVoice, 'change' | 'isUnmatched'>): VoiceNoticeText | null {
  if (name === null) return { text: 'No voice: save the story first (3 · Script), then record it in 4 · Voice.' };
  if (saved.isLoading) return null;
  if (saved.isLoadFailed) return { text: 'No voice: the recording could not be loaded.', button: 'Open 4 · Voice' };
  if (!saved.hasSound) return { text: 'No voice yet, so this plays without sound. Press Record, read the lines, press Stop, then Transcribe.', button: 'Record my voice' };
  if (!saved.record) return { text: 'No voice yet: the recording is saved, but not transcribed. Press Transcribe.', button: 'Open 4 · Voice' };
  if (voice.change) return { text: 'The story changed since the recording, so it plays without your voice. Record it again.', button: 'Open 4 · Voice' };
  if (voice.isUnmatched) return { text: 'The recording does not fit this story. Record it again.', button: 'Open 4 · Voice' };
  return null;
}
