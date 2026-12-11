import { findPattern } from '../patterns/catalogue';
import { notAppliedSchema } from '../spec-draft';
import { formatStoryboardSpec, parseStoryboardSpec, specLabel, type SpecItem, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import { stripFence, type ChatFn, type ChatMessage } from './generate';
import { checkSpecDraft, type GenerateSpecResult } from './generate-spec';

/**
 * Storyboard spec + review notes → revised spec (KS5). The model gets the spec as
 * JSON (the shape it answers in), the notes named by key snapshot, and the key
 * snapshots that are approved. A revision is accepted only when it compiles,
 * every scene without a note is unchanged, and every approved key snapshot is
 * unchanged; otherwise the issues go back to the model. A note the spec cannot
 * express comes back in `notApplied` with the reason, so the person is told
 * instead of getting a different change or none.
 */

/** A change request on one key snapshot, or on an interim step leading to it. */
export interface RevisionNote {
  /** 1-based scene number. */
  scene: number;
  /** 1-based key snapshot number within the scene. */
  snapshot: number;
  /** 1-based interim step leading to the key snapshot (`1.2b` is step 2). */
  step?: number;
  /** The line spoken there, for context. */
  line?: string;
  note: string;
}

/** An approved key snapshot: it must come back unchanged. */
export interface KeySnapshotRef {
  scene: number;
  snapshot: number;
}

export interface ReviseSpecOptions {
  spec: StoryboardSpec;
  notes: readonly RevisionNote[];
  approved?: readonly KeySnapshotRef[];
  /** The tester's general feedback on the run, when any. */
  feedback?: string;
  /** The storyboard spec guide, sent as the system prompt. */
  guide: string;
  chat: ChatFn;
  maxAttempts?: number;
  isKnownIcon?: (icon: string) => boolean;
}

/** A note the revision did not carry out: where (`1.2`, `1.2b`) and why. */
export interface NotApplied {
  where: string;
  reason: string;
}

export interface ReviseSpecResult extends GenerateSpecResult {
  /** Notes, or parts of notes, the model could not carry out, with the reason. */
  notApplied: NotApplied[];
  /** The revised spec equals the one it revised. */
  unchanged: boolean;
}

const DEFAULT_ATTEMPTS = 3;

const NOTHING_CHANGED =
  'Nothing changed. Apply each note, or list it in notApplied with the reason (for example: it is already so, or the spec has no field for it).';

export async function reviseStoryboardSpec(options: ReviseSpecOptions): Promise<ReviseSpecResult> {
  const before = roundTrip(options.spec);
  const issues = requestIssues(before, options);
  if (issues.length > 0) return { ok: false, attempts: 0, text: null, issues, notApplied: [], unchanged: true };
  const maxAttempts = Math.max(1, options.maxAttempts ?? DEFAULT_ATTEMPTS);
  const messages: ChatMessage[] = [
    { role: 'system', content: options.guide },
    { role: 'user', content: revisionRequest(before, options) },
  ];
  let last: ReviseSpecResult = { ok: false, attempts: 0, text: null, issues: ['The model was not called'], notApplied: [], unchanged: true };
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const reply = await options.chat(messages);
    const { draft, notApplied } = splitReply(reply);
    const checked = checkSpecDraft(draft, options.isKnownIcon);
    const unchanged = checked.spec ? sameSpec(before, checked.spec) : false;
    const kept = checked.spec ? keptIssues(before, checked.spec, options) : [];
    const silent = checked.ok && unchanged && notApplied.length === 0 ? [NOTHING_CHANGED] : [];
    const found = [...checked.issues, ...kept, ...silent];
    last = { ...checked, ok: checked.ok && found.length === 0, issues: found, attempts: attempt, notApplied, unchanged };
    if (last.ok) return last;
    messages.push(
      { role: 'assistant', content: stripFence(reply) },
      {
        role: 'user',
        content: `That revision has issues:\n${last.issues.map((issue) => `- ${issue}`).join('\n')}\nFix only what these messages name, and return the whole revised spec as JSON.`,
      },
    );
  }
  return last;
}

/** The prompt: what to change, what to keep, and the current spec as JSON. */
export function revisionRequest(spec: StoryboardSpec, options: Pick<ReviseSpecOptions, 'notes' | 'approved' | 'feedback'>): string {
  const noted = notedScenes(options.notes);
  const untouched = spec.scenes.map((_, index) => index + 1).filter((scene) => !noted.has(scene));
  const approved = (options.approved ?? []).map((ref) => specLabel(ref.scene - 1, ref.snapshot - 1));
  return [
    'Revise this storyboard spec. Apply each note below; change nothing the notes do not ask for.',
    '',
    'Notes, by key snapshot (1.2 is scene 1, key snapshot 2; 1.2b is the second interim step leading to it):',
    ...options.notes.map(noteLine),
    ...(options.feedback?.trim() ? ['', `General feedback on the whole story: ${options.feedback.trim()}`] : []),
    '',
    'Keep exactly as they are, word for word:',
    `- approved key snapshots: ${approved.length > 0 ? approved.join(', ') : 'none'};`,
    `- scenes without notes: ${untouched.length > 0 ? untouched.join(', ') : 'none'}.`,
    'A note may change a key snapshot\'s pattern, items, look, size, reveal, lines or say lines, add a key snapshot next to it or remove it. Keep the names of key snapshots you keep.',
    'Change only what a note names: keep the pattern, main, items and say lines unless the note asks about them. A note about how things look (size, icons, labels) never changes the pattern.',
    'Never make a different change in place of the one asked. When a note, or part of it, cannot be done with the spec\'s fields (a position, a second line of text, arrows, a speed) or is already so, leave that part as it is and list it in notApplied: where (such as 1.2) and a short reason the person can act on. Use [] when every note was carried out.',
    '',
    'The current spec, as JSON in the shape you answer in:',
    JSON.stringify(specToDraft(spec)),
    '',
    'Return the whole revised spec as JSON.',
  ].join('\n');
}

function noteLine(note: RevisionNote): string {
  const where = `${specLabel(note.scene - 1, note.snapshot - 1)}${note.step ? String.fromCharCode(96 + note.step) : ''}`;
  return `- ${where}${note.line ? ` (line: "${note.line}")` : ''}: ${note.note.trim()}`;
}

/** The reply's `notApplied` list, and the rest of the reply as the draft to check. */
function splitReply(reply: string): { draft: string; notApplied: NotApplied[] } {
  let json: unknown;
  try {
    json = JSON.parse(stripFence(reply));
  } catch {
    return { draft: reply, notApplied: [] };
  }
  if (!json || typeof json !== 'object' || Array.isArray(json) || !('notApplied' in json)) return { draft: reply, notApplied: [] };
  const { notApplied, ...rest } = json as Record<string, unknown>;
  const parsed = notAppliedSchema.safeParse(notApplied ?? []);
  return { draft: JSON.stringify(rest), notApplied: parsed.success ? parsed.data : [] };
}

/** Same title, style, length and scenes, ignoring restated pattern defaults. */
function sameSpec(before: StoryboardSpec, after: StoryboardSpec): boolean {
  const plain = (spec: StoryboardSpec) => canonical({ ...spec, scenes: spec.scenes.map(sceneSansDefaults) });
  return plain(before) === plain(after);
}

/** Notes and approvals must name key snapshots the spec has. */
function requestIssues(spec: StoryboardSpec, options: Pick<ReviseSpecOptions, 'notes' | 'approved'>): string[] {
  const issues: string[] = [];
  if (options.notes.length === 0) issues.push('There are no notes to revise from');
  for (const ref of [...options.notes, ...(options.approved ?? [])]) {
    if (!snapshotAt(spec, ref)) issues.push(`Key snapshot ${specLabel(ref.scene - 1, ref.snapshot - 1)} is not in the spec`);
  }
  return issues;
}

/**
 * Scenes without notes must come back unchanged, and approved key snapshots
 * (found by name in their scene) unchanged too.
 */
export function keptIssues(before: StoryboardSpec, after: StoryboardSpec, options: Pick<ReviseSpecOptions, 'notes' | 'approved'>): string[] {
  const issues: string[] = [];
  const noted = notedScenes(options.notes);
  before.scenes.forEach((scene, index) => {
    if (noted.has(index + 1)) return;
    const revised = after.scenes[index];
    if (!revised || canonical(sceneSansDefaults(revised)) !== canonical(sceneSansDefaults(scene))) {
      issues.push(`Scene ${index + 1} "${scene.title}" has no notes; return it exactly as it was`);
    }
  });
  for (const ref of options.approved ?? []) {
    const label = specLabel(ref.scene - 1, ref.snapshot - 1);
    const old = snapshotAt(before, ref);
    if (!old) continue;
    const match = after.scenes[ref.scene - 1]?.snapshots.find((snapshot) => snapshot.name === old.name);
    if (!match) issues.push(`Key snapshot ${label} "${old.name}" is approved; keep it, under the same name`);
    else {
      const fields = changedFields(old, match);
      if (fields.length > 0) issues.push(`Key snapshot ${label} "${old.name}" is approved; return it exactly as it was (it changed: ${fields.join(', ')})`);
    }
  }
  return issues;
}

/** For each key snapshot of `after`, the key snapshot of `before` it equals, if any (same scene, same name, same content). */
export function unchangedKeySnapshots(before: StoryboardSpec, after: StoryboardSpec): Map<string, KeySnapshotRef> {
  const kept = new Map<string, KeySnapshotRef>();
  after.scenes.forEach((scene, sceneIndex) => {
    const old = before.scenes[sceneIndex];
    if (!old) return;
    scene.snapshots.forEach((snapshot, index) => {
      const at = old.snapshots.findIndex((item) => item.name === snapshot.name && changedFields(item, snapshot).length === 0);
      if (at >= 0) kept.set(specLabel(sceneIndex, index), { scene: sceneIndex + 1, snapshot: at + 1 });
    });
  });
  return kept;
}

function notedScenes(notes: readonly RevisionNote[]): Set<number> {
  return new Set(notes.map((note) => note.scene));
}

function snapshotAt(spec: StoryboardSpec, ref: KeySnapshotRef): SpecKeySnapshot | undefined {
  return spec.scenes[ref.scene - 1]?.snapshots[ref.snapshot - 1];
}

/** The spec as the parser reads its own text, so both sides of a comparison have the same defaults. */
function roundTrip(spec: StoryboardSpec): StoryboardSpec {
  const parsed = parseStoryboardSpec(formatStoryboardSpec(spec));
  return parsed.ok ? parsed.spec : spec;
}

/** The fields of a key snapshot that differ, ignoring a field set to its pattern's default on one side and left out on the other. */
function changedFields(before: SpecKeySnapshot, after: SpecKeySnapshot): string[] {
  const a = sansDefaults(before) as unknown as Record<string, unknown>;
  const b = sansDefaults(after) as unknown as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  return keys.filter((key) => canonical(a[key]) !== canonical(b[key]));
}

/** A key snapshot without the fields that only restate its pattern's defaults. */
function sansDefaults(snapshot: SpecKeySnapshot): SpecKeySnapshot {
  const defaults = findPattern(snapshot.pattern)?.defaults ?? {};
  const copy: SpecKeySnapshot = { ...snapshot };
  if (copy.size !== undefined && copy.size === defaults.size) delete copy.size;
  if (copy.reveal !== undefined && copy.reveal === defaults.reveal) delete copy.reveal;
  if (copy.lines !== undefined && copy.lines === defaults.lines) delete copy.lines;
  if (copy.look !== undefined && copy.look === defaults.look) delete copy.look;
  return copy;
}

function sceneSansDefaults(scene: StoryboardSpec['scenes'][number]) {
  return { ...scene, snapshots: scene.snapshots.map(sansDefaults) };
}

/** Stable JSON: keys sorted, so field order never counts as a change. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    inner && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : inner,
  );
}

/** The spec in the draft JSON shape: every field present, null for none. */
export function specToDraft(spec: StoryboardSpec): Record<string, unknown> {
  return {
    title: spec.title,
    style: spec.style ?? null,
    lengthSeconds: spec.lengthSeconds ?? null,
    scenes: spec.scenes.map((scene) => ({
      title: scene.title,
      snapshots: scene.snapshots.map((snapshot) => ({
        name: snapshot.name ?? '',
        pattern: snapshot.pattern,
        main: snapshot.main ? draftItem(snapshot.main) : null,
        items: snapshot.items.map(draftItem),
        columns: snapshot.columns ? snapshot.columns.map((column) => column.map(draftItem)) : null,
        look: snapshot.look ?? null,
        size: snapshot.size ?? null,
        reveal: snapshot.reveal ?? null,
        lines: snapshot.lines ?? null,
        arrange: snapshot.arrange ?? null,
        say: snapshot.say,
      })),
    })),
  };
}

function draftItem(item: SpecItem): Record<string, unknown> {
  return { label: item.label, icon: item.icon ? item.icon.replace(/^lucide:/, '') : null, tone: item.tone ?? null };
}
