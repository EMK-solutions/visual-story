import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { voiceRecordSchema, type VoiceRecord } from '@/lib/voice-record';

/**
 * Lab files in `apps/story/scripts/`, one name per story:
 * `<name>.script.json` (the script), `<name>.outline.md` (the outline it was
 * written from), `<name>.spec.md` (the storyboard spec it was compiled from)
 * and `<name>.review.json` (storyboard approvals per key snapshot).
 *
 * The voice has two more files, kept apart from the kinds above so that
 * `/api/scripts` can't reach them: `<name>.voice.wav` (the recording) and
 * `<name>.voice.json` (its transcript). Both are git-ignored.
 */
const SCRIPTS_DIR = path.join(process.cwd(), 'scripts');
export const SCRIPT_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;

export const LAB_FILE_KINDS = ['script', 'outline', 'spec', 'review'] as const;
export type LabFileKind = (typeof LAB_FILE_KINDS)[number];

const SUFFIX: Record<LabFileKind, string> = {
  script: '.script.json',
  outline: '.outline.md',
  spec: '.spec.md',
  review: '.review.json',
};

export function isLabFileKind(value: string | null): value is LabFileKind {
  return value !== null && (LAB_FILE_KINDS as readonly string[]).includes(value);
}

export async function listScripts(kind: LabFileKind = 'script'): Promise<string[]> {
  const suffix = SUFFIX[kind];
  try {
    const files = await readdir(SCRIPTS_DIR);
    return files.filter((file) => file.endsWith(suffix)).map((file) => file.slice(0, -suffix.length)).sort();
  } catch {
    return [];
  }
}

/** The file's text, or null when there is no such file. Names are checked, never joined raw. */
export async function readScript(name: string, kind: LabFileKind = 'script'): Promise<string | null> {
  if (!SCRIPT_NAME.test(name)) return null;
  try {
    return await readFile(path.join(SCRIPTS_DIR, `${name}${SUFFIX[kind]}`), 'utf8');
  } catch {
    return null;
  }
}

export async function writeScript(name: string, text: string, kind: LabFileKind = 'script'): Promise<void> {
  if (!SCRIPT_NAME.test(name)) throw new Error('Invalid script name');
  await mkdir(SCRIPTS_DIR, { recursive: true });
  await writeFile(path.join(SCRIPTS_DIR, `${name}${SUFFIX[kind]}`), text.endsWith('\n') ? text : `${text}\n`, 'utf8');
}

const VOICE_SOUND_SUFFIX = '.voice.wav';
const VOICE_RECORD_SUFFIX = '.voice.json';

function voicePath(name: string, suffix: string): string {
  if (!SCRIPT_NAME.test(name)) throw new Error('Invalid script name');
  return path.join(SCRIPTS_DIR, `${name}${suffix}`);
}

/** The recording's WAV bytes, or null when there is none (or the name is not valid). */
export async function readVoiceSound(name: string): Promise<Uint8Array | null> {
  if (!SCRIPT_NAME.test(name)) return null;
  try {
    return new Uint8Array(await readFile(voicePath(name, VOICE_SOUND_SUFFIX)));
  } catch {
    return null;
  }
}

/** Saves a recording. The record of the old one is removed first: it describes other sound. */
export async function writeVoiceSound(name: string, bytes: Uint8Array): Promise<void> {
  const soundPath = voicePath(name, VOICE_SOUND_SUFFIX);
  await mkdir(SCRIPTS_DIR, { recursive: true });
  await rm(voicePath(name, VOICE_RECORD_SUFFIX), { force: true });
  await writeFile(soundPath, bytes);
}

/** The transcript record, or null when it is missing, broken or of the wrong shape. */
export async function readVoiceRecord(name: string): Promise<VoiceRecord | null> {
  if (!SCRIPT_NAME.test(name)) return null;
  try {
    const parsed = voiceRecordSchema.safeParse(JSON.parse(await readFile(voicePath(name, VOICE_RECORD_SUFFIX), 'utf8')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function writeVoiceRecord(name: string, record: VoiceRecord): Promise<void> {
  const recordPath = voicePath(name, VOICE_RECORD_SUFFIX);
  await mkdir(SCRIPTS_DIR, { recursive: true });
  await writeFile(recordPath, `${JSON.stringify(record, null, 2)}\n`, 'utf8');
}

/** Removes both voice files; nothing to remove is not an error. */
export async function deleteVoice(name: string): Promise<void> {
  const soundPath = voicePath(name, VOICE_SOUND_SUFFIX);
  const recordPath = voicePath(name, VOICE_RECORD_SUFFIX);
  await rm(soundPath, { force: true });
  await rm(recordPath, { force: true });
}
