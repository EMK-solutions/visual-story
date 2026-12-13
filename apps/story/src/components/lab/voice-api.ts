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

/** Saves the recording and the lines that were read beside the story. Removes the old record. */
export async function saveVoiceSound(name: string, wav: Blob, lines: readonly string[]): Promise<void> {
  const form = new FormData();
  form.set('sound', wav, 'voice.wav');
  form.set('lines', JSON.stringify(lines));
  await json(await fetch(voiceUrl(name), { method: 'PUT', body: form }));
}

/** Transcribes the saved recording; the route saves and answers the record. */
export async function transcribeVoice(name: string): Promise<VoiceRecord> {
  const response = await fetch('/api/transcribe', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ name }) });
  return (await json<{ record: VoiceRecord }>(response)).record;
}

/** Saves the lines the recording is matched with from now on. Sound and transcript stay. */
export async function saveVoiceLines(name: string, lines: readonly string[]): Promise<VoiceRecord> {
  const response = await fetch(voiceUrl(name), { method: 'PATCH', headers: JSON_HEADERS, body: JSON.stringify({ lines }) });
  return (await json<{ record: VoiceRecord }>(response)).record;
}

/** Removes the recording and its record. */
export async function deleteVoice(name: string): Promise<void> {
  await json(await fetch(voiceUrl(name), { method: 'DELETE' }));
}
