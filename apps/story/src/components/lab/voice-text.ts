import type { VoiceRecord } from '@/lib/voice-record';

/** `0:07`, `5:00`: whole seconds, rounded down. */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** "103 words · 0:47", "not transcribed", or nothing when there is no recording. */
export function voiceMeta(record: VoiceRecord | null, hasSound: boolean): string | undefined {
  if (record) {
    const count = record.transcript.words.length;
    return `${count} ${count === 1 ? 'word' : 'words'} · ${formatClock(record.transcript.durationSeconds)}`;
  }
  return hasSound ? 'not transcribed' : undefined;
}
