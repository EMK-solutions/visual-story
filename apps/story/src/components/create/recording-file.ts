import type { OriginalExtension } from '@/lib/story-voice';

/** What a browser records, by its type. */
const EXTENSION_OF_TYPE: Readonly<Record<string, OriginalExtension>> = { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg' };

/** Undefined for a type the server does not keep. */
export function recordedExtension({ type }: Blob): OriginalExtension | undefined {
  // The browser adds parameters: 'audio/webm;codecs=opus'.
  return EXTENSION_OF_TYPE[type.split(';')[0].trim().toLowerCase()];
}

/** The name of a recording that the author saves on the computer. *Add files* takes it by its ending. */
export const recordingFileName = (file: Blob): string => `My recording.${recordedExtension(file) ?? 'webm'}`;
