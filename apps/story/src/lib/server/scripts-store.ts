import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { voiceLinesSchema, voiceOriginSchema, voiceRecordSchema, type VoiceOrigin, type VoiceRecord } from '@/lib/voice-record';
import { sharedVoiceDir } from './voice-dir';

/**
 * Lab files in `apps/story/scripts/`, one name per story:
 * `<name>.script.json` (the script), `<name>.outline.md` (the outline it was
 * written from), `<name>.spec.md` (the storyboard spec it was compiled from)
 * `<name>.review.json` (storyboard approvals per key snapshot) and
 * `<name>.narration.md` (the script a generated voice reads, as the author wrote it).
 *
 * The voice has two more files, kept apart from the kinds above so that
 * `/api/scripts` can't reach them: `<name>.voice.wav` (the recording) and
 * `<name>.voice.json` (the lines that were read, then also the transcript). Both are git-ignored,
 * and all worktrees share those of the main checkout (`voice-dir.ts`).
 */
const SCRIPTS_DIR = path.join(process.cwd(), 'scripts');
const VOICE_DIR = sharedVoiceDir(process.cwd());
export const SCRIPT_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;

export const LAB_FILE_KINDS = ['script', 'outline', 'spec', 'review', 'narration'] as const;
export type LabFileKind = (typeof LAB_FILE_KINDS)[number];

const SUFFIX: Record<LabFileKind, string> = {
  script: '.script.json',
  outline: '.outline.md',
  spec: '.spec.md',
  review: '.review.json',
  narration: '.narration.md',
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
  return path.join(VOICE_DIR, `${name}${suffix}`);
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

/**
 * Saves a sound and the lines that were read, and who speaks when it is not the author's own voice.
 * The record of the old one is removed first: it describes other sound.
 */
export async function writeVoiceSound(name: string, bytes: Uint8Array, lines: readonly string[], origin: VoiceOrigin = {}): Promise<void> {
  const soundPath = voicePath(name, VOICE_SOUND_SUFFIX);
  await mkdir(VOICE_DIR, { recursive: true });
  await rm(voicePath(name, VOICE_RECORD_SUFFIX), { force: true });
  await writeFile(soundPath, bytes);
  await writeFile(voicePath(name, VOICE_RECORD_SUFFIX), `${JSON.stringify({ lines, ...origin }, null, 2)}\n`, 'utf8');
}

async function readVoiceJson(name: string): Promise<unknown> {
  if (!SCRIPT_NAME.test(name)) return null;
  try {
    return JSON.parse(await readFile(voicePath(name, VOICE_RECORD_SUFFIX), 'utf8'));
  } catch {
    return null;
  }
}

/** The lines that were read for the saved recording, or null when they are not known. */
export async function readVoiceLines(name: string): Promise<string[] | null> {
  const parsed = voiceLinesSchema.safeParse(await readVoiceJson(name));
  return parsed.success ? parsed.data.lines : null;
}

/** Who speaks in the saved voice; `{}` for an own recording, a broken file, or none. */
export async function readVoiceOrigin(name: string): Promise<VoiceOrigin> {
  const parsed = voiceOriginSchema.safeParse(await readVoiceJson(name));
  return parsed.success ? parsed.data : {};
}

/** The transcript record, or null when it is missing, broken, or the recording is not transcribed yet. */
export async function readVoiceRecord(name: string): Promise<VoiceRecord | null> {
  const parsed = voiceRecordSchema.safeParse(await readVoiceJson(name));
  return parsed.success ? parsed.data : null;
}

export async function writeVoiceRecord(name: string, record: VoiceRecord): Promise<void> {
  const recordPath = voicePath(name, VOICE_RECORD_SUFFIX);
  await mkdir(VOICE_DIR, { recursive: true });
  await writeFile(recordPath, `${JSON.stringify(record, null, 2)}\n`, 'utf8');
}

/**
 * Puts other lines into the transcript record and leaves everything else in it as it is.
 * `null`, and nothing written, when the recording is not transcribed. The file is replaced
 * as a whole: the transcript was paid for, and a write that stops halfway must not lose it.
 */
export async function updateVoiceLines(name: string, lines: readonly string[]): Promise<VoiceRecord | null> {
  const saved = await readVoiceJson(name);
  const parsed = voiceRecordSchema.safeParse(saved);
  if (!parsed.success) return null;
  // A story name has no dots, so this can't be the record of another story; the suffix keeps it out of git.
  const draftPath = path.join(VOICE_DIR, `${name}.new${VOICE_RECORD_SUFFIX}`);
  try {
    await writeFile(draftPath, `${JSON.stringify({ ...(saved as object), lines }, null, 2)}\n`, 'utf8');
    await rename(draftPath, voicePath(name, VOICE_RECORD_SUFFIX));
  } finally {
    await rm(draftPath, { force: true });
  }
  return { ...parsed.data, lines: [...lines] };
}

/** Removes both voice files; nothing to remove is not an error. */
export async function deleteVoice(name: string): Promise<void> {
  const soundPath = voicePath(name, VOICE_SOUND_SUFFIX);
  const recordPath = voicePath(name, VOICE_RECORD_SUFFIX);
  await rm(soundPath, { force: true });
  await rm(recordPath, { force: true });
}
