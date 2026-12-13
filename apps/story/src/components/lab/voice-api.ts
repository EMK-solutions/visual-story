import type { VoiceRecord } from '@/lib/voice-record';
import { json } from './lab-api';

/** Browser calls to the dev-only voice routes. Each throws with the route's `error` text. */

const JSON_HEADERS = { 'Content-Type': 'application/json' };

const voiceUrl = (name: string, part?: 'sound') => `/api/voice?name=${encodeURIComponent(name)}${part ? `&part=${part}` : ''}`;

/** What is saved beside the story: whether there is a sound, and its transcript record if any. */
export async function fetchVoice(name: string): Promise<{ hasSound: boolean; record: VoiceRecord | null }> {
  const data = await json<{ hasSound: boolean; record: VoiceRecord | null }>(await fetch(voiceUrl(name), { cache: 'no-store' }));
  return { hasSound: data.hasSound, record: data.record };
}

export async function fetchVoiceSound(name: string): Promise<Blob> {
  const response = await fetch(voiceUrl(name, 'sound'), { cache: 'no-store' });
  if (!response.ok) await json(response);
  return response.blob();
}

/** Saves the recording beside the story. Removes the old record. */
export async function saveVoiceSound(name: string, wav: Blob): Promise<void> {
  await json(await fetch(voiceUrl(name), { method: 'PUT', headers: { 'Content-Type': 'audio/wav' }, body: wav }));
}

/** Transcribes the saved recording; the route saves and answers the record. */
export async function transcribeVoice(name: string, lines: string[]): Promise<VoiceRecord> {
  const response = await fetch('/api/transcribe', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ name, lines }) });
  return (await json<{ record: VoiceRecord }>(response)).record;
}

/** Removes the recording and its record. */
export async function deleteVoice(name: string): Promise<void> {
  await json(await fetch(voiceUrl(name), { method: 'DELETE' }));
}
