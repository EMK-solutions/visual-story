import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { voiceLinesSchema, voiceOriginSchema, voiceRecordSchema, type VoiceOrigin, type VoiceRecord } from '@/lib/voice-record';
import { isSameSound } from './same-sound';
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

const isMissingFile = (error: unknown): boolean => error instanceof Error && 'code' in error && error.code === 'ENOENT';

export function isLabFileKind(value: string | null): value is LabFileKind {
  return value !== null && (LAB_FILE_KINDS as readonly string[]).includes(value);
}

/** The names that have a file of this kind; none when the folder is not there. Throws when it can't be read: a saved name would then look free. */
export async function listScripts(kind: LabFileKind = 'script'): Promise<string[]> {
  const suffix = SUFFIX[kind];
  try {
    const files = await readdir(SCRIPTS_DIR);
    return files.filter((file) => file.endsWith(suffix)).map((file) => file.slice(0, -suffix.length)).sort();
  } catch (error) {
    if (isMissingFile(error)) return [];
    throw error;
  }
}

/**
 * The file's text, or null when there is no such file. Names are checked, never joined raw.
 * Throws when there is one that can't be read: taken for "none", it would be replaced without a question.
 */
export async function readScript(name: string, kind: LabFileKind = 'script'): Promise<string | null> {
  if (!SCRIPT_NAME.test(name)) return null;
  try {
    return await readFile(path.join(SCRIPTS_DIR, `${name}${SUFFIX[kind]}`), 'utf8');
  } catch (error) {
    if (isMissingFile(error)) return null;
    throw error;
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

/**
 * The recording's WAV bytes, or null when there is none (or the name is not valid).
 * Throws when there is one that can't be read, for example while another program holds it:
 * taken for "no recording", it would be replaced without a question.
 */
export async function readVoiceSound(name: string): Promise<Uint8Array | null> {
  if (!SCRIPT_NAME.test(name)) return null;
  try {
    return new Uint8Array(await readFile(voicePath(name, VOICE_SOUND_SUFFIX)));
  } catch (error) {
    if (isMissingFile(error)) return null;
    throw error;
  }
}

/**
 * The last change of each story's voice that is under way. It is kept on `globalThis` because every route
 * can be given its own copy of this module.
 */
const QUEUES_KEY = Symbol.for('visualstory.voice-queues');
type VoiceQueues = Map<string, Promise<void>>;

function voiceQueues(): VoiceQueues {
  const holder = globalThis as { [QUEUES_KEY]?: VoiceQueues };
  return (holder[QUEUES_KEY] ??= new Map());
}

/** Runs the changes of one story's voice one after the other, also after one that failed. Never call it inside itself. */
function inVoiceQueue<T>(name: string, change: () => Promise<T>): Promise<T> {
  const queues = voiceQueues();
  const result = (queues.get(name) ?? Promise.resolve()).then(change);
  const done: Promise<void> = result.then(
    () => undefined,
    () => undefined,
  ).then(() => {
    if (queues.get(name) === done) queues.delete(name);
  });
  queues.set(name, done);
  return result;
}

const RENAME_WAITS_MS = [30, 100, 250];
const isHeldFile = (error: unknown): boolean => error instanceof Error && 'code' in error && (error.code === 'EPERM' || error.code === 'EBUSY');

/** Renames a file. On Windows a virus scanner or a player can hold a file for a moment, so that is tried again. */
async function renameFile(from: string, to: string): Promise<void> {
  for (const wait of RENAME_WAITS_MS) {
    try {
      return await rename(from, to);
    } catch (error) {
      if (!isHeldFile(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  await rename(from, to);
}

/** Renames a file; false when there is none. */
async function moveIfThere(from: string, to: string): Promise<boolean> {
  try {
    await renameFile(from, to);
    return true;
  } catch (error) {
    if (isMissingFile(error)) return false;
    throw error;
  }
}

/** Removes a file that is no longer needed. One that stays does no harm, so it is no error. */
async function removeLeftover(file: string): Promise<void> {
  await rm(file, { force: true }).catch(() => undefined);
}

/**
 * Puts the new sound and its record in the place of the old ones. The old record describes the old sound, so it
 * is out of the way before the new sound arrives, and comes back when the old sound stays. When it can't come
 * back, its file is kept: the transcript was paid for.
 */
async function swapVoice(name: string, soundDraft: string, recordDraft: string, asidePath: string): Promise<void> {
  const recordPath = voicePath(name, VOICE_RECORD_SUFFIX);
  const hasOldRecord = await moveIfThere(recordPath, asidePath);
  try {
    await renameFile(soundDraft, voicePath(name, VOICE_SOUND_SUFFIX));
  } catch (error) {
    if (hasOldRecord) await renameFile(asidePath, recordPath).catch(() => undefined);
    throw error;
  }
  try {
    await renameFile(recordDraft, recordPath);
  } finally {
    if (hasOldRecord) await removeLeftover(asidePath);
  }
}

/** What is saved with the lines: who speaks and, when the sound is transcribed already, its transcript. */
export type VoiceDetails = VoiceOrigin & Partial<Pick<VoiceRecord, 'service' | 'transcript'>>;

async function saveVoice(name: string, bytes: Uint8Array, lines: readonly string[], details: VoiceDetails): Promise<void> {
  // A story name has no dots, so these can't be the files of another story; the suffixes keep them out of git.
  const draft = voicePath(name, `.${randomUUID()}`);
  const soundDraft = `${draft}.take${VOICE_SOUND_SUFFIX}`;
  const recordDraft = `${draft}.take${VOICE_RECORD_SUFFIX}`;
  await mkdir(VOICE_DIR, { recursive: true });
  try {
    await writeFile(soundDraft, bytes);
    await writeFile(recordDraft, `${JSON.stringify({ lines, ...details }, null, 2)}\n`, 'utf8');
    await swapVoice(name, soundDraft, recordDraft, `${draft}.before${VOICE_RECORD_SUFFIX}`);
  } finally {
    await removeLeftover(soundDraft);
    await removeLeftover(recordDraft);
  }
}

/**
 * Saves a sound and the lines that were read, and who speaks when it is not the author's own voice.
 * Both are written to files of their own first. While the new sound is not in place, a failure leaves the old
 * sound and its record. When only the new record can't be put in place, the new sound stays without one.
 */
export async function writeVoiceSound(name: string, bytes: Uint8Array, lines: readonly string[], origin: VoiceOrigin = {}): Promise<void> {
  await inVoiceQueue(name, () => saveVoice(name, bytes, lines, origin));
}

/**
 * Saves a sound like `writeVoiceSound`, but only when the saved one is still `before` (null: none).
 * Answers false, with nothing written, when it was replaced, deleted or added meanwhile.
 * The look and the write are one change, so no recording can be saved between them.
 * With a transcript in `details` the record is whole at once, so a sound that is cut never lies beside the times of the old one.
 */
export async function replaceVoiceSound(
  name: string,
  before: Uint8Array | null,
  bytes: Uint8Array,
  lines: readonly string[],
  details: VoiceDetails = {},
): Promise<boolean> {
  return inVoiceQueue(name, async () => {
    if (!isSameSound(before, await readVoiceSound(name))) return false;
    await saveVoice(name, bytes, lines, details);
    return true;
  });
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
  // In the queue: the record that is read must not come back beside a sound that was cut or replaced meanwhile.
  return inVoiceQueue(name, () => replaceLines(name, lines));
}

async function replaceLines(name: string, lines: readonly string[]): Promise<VoiceRecord | null> {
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
  await inVoiceQueue(name, async () => {
    await rm(soundPath, { force: true });
    await rm(recordPath, { force: true });
  });
}
