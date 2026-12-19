import { z } from 'zod';
import type { AnswerTextField } from '@visual-flow/story-core';

/**
 * Local text edits of a story (TM P7): what the author changed, kept in the browser's `localStorage`, one entry per
 * story. Never sent anywhere. Doc: `story/text-and-fonts.md`, *Live text edits*.
 */

/** One local edit: the field's value when it was made (`from`) and the author's (`to`). */
export interface TextEdit {
  from: string | number;
  to: string | number;
}
export type EditMap = Readonly<Record<string, TextEdit>>;
/** A saved edit whose field no longer has its `from` value (or no longer exists): kept, never applied. */
export interface StaleEdit {
  key: string;
  edit: TextEdit;
  now: string | number | null;
  label: string;
}

export const TEXT_EDITS_PREFIX = 'visual-story:text-edits:v1:';
/** At most this many edits per story. */
export const MAX_EDITS = 200;
/** At most this many characters in one edited text. */
export const MAX_TEXT = 1000;
const MAX_KEY = 500;
const VERSION = 1;

export const READ_NOTICE = 'The saved edits of this story could not be read and are ignored.';
export const NO_STORAGE_NOTICE = 'This browser keeps no edits (no local storage); your edits stay until the page is closed.';
export const writeNotice = (message: string): string => `Not saved in this browser (${message}); your edits stay until the page is closed.`;
export const EMPTY_NOTICE = 'A text cannot be empty; the stored words stay.';
export const BRACES_NOTICE = 'Double braces {{ }} are not allowed in words.';
export const NUMBER_NOTICE = 'A number is needed here.';
export const TOO_LONG_NOTICE = `At most ${MAX_TEXT} characters.`;
export const TOO_MANY_NOTICE = `At most ${MAX_EDITS} edits per story; set some back to the stored words first.`;

const valueSchema = z.union([z.string(), z.number()]);
const savedSchema = z.object({
  version: z.literal(VERSION),
  edits: z
    .record(z.string().min(1).max(MAX_KEY), z.object({ from: valueSchema, to: z.union([z.string().max(MAX_TEXT), z.number()]) }))
    .refine((edits) => Object.keys(edits).length <= MAX_EDITS),
});

/** The message of what a storage threw (a DOMException of another realm is not an `Error` here). */
const messageOf = (error: unknown): string => (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string' ? error.message : 'storage failed');

export const editsStorageKey = (editKey: string): string => `${TEXT_EDITS_PREFIX}${editKey}`;

/** `window.localStorage`, or null on the server or when reading it throws (some private modes). */
export function browserStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The saved edits of a story; `{}` when there are none. Malformed JSON or a value that fails the schema: `{}` and the READ notice (the item is left as it is until the next write). */
export function readEdits(storage: Storage | null, editKey: string): { edits: EditMap; notice: string | null } {
  if (storage === null) return { edits: {}, notice: null };
  try {
    const raw = storage.getItem(editsStorageKey(editKey));
    if (raw === null) return { edits: {}, notice: null };
    const parsed = savedSchema.safeParse(JSON.parse(raw));
    return parsed.success ? { edits: parsed.data.edits, notice: null } : { edits: {}, notice: READ_NOTICE };
  } catch {
    return { edits: {}, notice: READ_NOTICE };
  }
}

/** Saves the edits of a story, or removes its item when `edits` is empty; returns a notice when it could not (no storage, a full storage), else null. */
export function writeEdits(storage: Storage | null, editKey: string, edits: EditMap): string | null {
  if (storage === null) return NO_STORAGE_NOTICE;
  try {
    if (Object.keys(edits).length === 0) storage.removeItem(editsStorageKey(editKey));
    else storage.setItem(editsStorageKey(editKey), JSON.stringify({ version: VERSION, edits }));
    return null;
  } catch (error) {
    return writeNotice(messageOf(error));
  }
}

/** Live edits (`to` by key; the field exists, its value equals `from` and `to` is words it accepts) and stale ones, in field order then key order. */
export function splitEdits(fields: readonly AnswerTextField[], edits: EditMap): { live: Record<string, string | number>; stale: StaleEdit[] } {
  const live: Record<string, string | number> = {};
  const stale: StaleEdit[] = [];
  const known = new Set<string>();
  for (const field of fields) {
    const edit = edits[field.key];
    if (edit === undefined || known.has(field.key)) continue;
    known.add(field.key);
    if (edit.from === field.value && typeof edit.to === typeof field.value && parsedEdit(field, String(edit.to)).ok) live[field.key] = edit.to;
    else stale.push({ key: field.key, edit, now: field.value, label: field.label });
  }
  for (const [key, edit] of Object.entries(edits)) if (!known.has(key)) stale.push({ key, edit, now: null, label: key });
  return { live, stale };
}

/** What the author typed into `field`, as the value to save, or why it is refused. */
export function parsedEdit(field: AnswerTextField, text: string): { ok: true; to: string | number } | { ok: false; notice: string } {
  if (typeof field.value === 'number') {
    return text.trim() === '' || !Number.isFinite(Number(text)) ? { ok: false, notice: NUMBER_NOTICE } : { ok: true, to: Number(text) };
  }
  if (text.trim() === '') return { ok: false, notice: EMPTY_NOTICE };
  if (text.includes('{{') || text.includes('}}')) return { ok: false, notice: BRACES_NOTICE };
  if (text.length > MAX_TEXT) return { ok: false, notice: TOO_LONG_NOTICE };
  return { ok: true, to: text };
}

/** What the author does to the edits of a story. */
export type EditAction =
  | { type: 'set'; key: string; text: string }
  | { type: 'reset'; key: string }
  | { type: 'discardAll' }
  | { type: 'discardStale'; key?: string };

/** The outcome of an action: new edits (saved, then laid out), only a notice (null: clear it), or nothing. */
export type EditOutcome = { kind: 'change'; edits: EditMap } | { kind: 'notice'; notice: string | null } | { kind: 'none' };

const without = (edits: EditMap, keys: readonly string[]): EditMap => Object.fromEntries(Object.entries(edits).filter(([key]) => !keys.includes(key)));

function resetOutcome(edits: EditMap, key: string): EditOutcome {
  return key in edits ? { kind: 'change', edits: without(edits, [key]) } : { kind: 'notice', notice: null };
}

function setOutcome(fields: readonly AnswerTextField[], edits: EditMap, key: string, text: string): EditOutcome {
  const field = fields.find((candidate) => candidate.key === key);
  if (field === undefined) return { kind: 'none' };
  const parsed = parsedEdit(field, text);
  if (!parsed.ok) return { kind: 'notice', notice: parsed.notice };
  if (parsed.to === field.value) return resetOutcome(edits, key);
  if (!(key in edits) && Object.keys(edits).length >= MAX_EDITS) return { kind: 'notice', notice: TOO_MANY_NOTICE };
  return { kind: 'change', edits: { ...edits, [key]: { from: field.value, to: parsed.to } } };
}

/** The next edits of a story after `action` (pure; the hook saves and lays out a change). */
export function nextEdits(fields: readonly AnswerTextField[], edits: EditMap, action: EditAction): EditOutcome {
  switch (action.type) {
    case 'set':
      return setOutcome(fields, edits, action.key, action.text);
    case 'reset':
      return resetOutcome(edits, action.key);
    case 'discardAll':
      return { kind: 'change', edits: without(edits, Object.keys(splitEdits(fields, edits).live)) };
    case 'discardStale': {
      const stale = splitEdits(fields, edits).stale.map((entry) => entry.key);
      return { kind: 'change', edits: without(edits, action.key === undefined ? stale : stale.filter((key) => key === action.key)) };
    }
  }
}
