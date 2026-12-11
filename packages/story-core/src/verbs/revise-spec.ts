import { layoutEntry } from '../layouts/catalogue';
import { notAppliedReplySchema, toDraft } from '../spec-draft';
import { formatStoryboardSpec, layoutOf, parseStoryboardSpec, specLabel, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import { stripFence, type ChatFn, type ChatMessage } from './generate';
import { checkSpecDraft, type GenerateSpecResult } from './generate-spec';
import { castSpec, type CastPicture } from './spec-cast';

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

/** A note, or a part of one, the revision did not carry out: where (`1.2`, `1.2b`) and why. */
export interface NotApplied {
  where: string;
  /** The rest of the note was carried out; the reason names what was not. */
  partly: boolean;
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
  if (issues.length > 0) return { ok: false, attempts: 0, text: null, issues, attemptIssues: [], notApplied: [], unchanged: true };
  const maxAttempts = Math.max(1, options.maxAttempts ?? DEFAULT_ATTEMPTS);
  const messages: ChatMessage[] = [
    { role: 'system', content: options.guide },
    { role: 'user', content: revisionRequest(before, options) },
  ];
  let last: ReviseSpecResult = { ok: false, attempts: 0, text: null, issues: ['The model was not called'], attemptIssues: [], notApplied: [], unchanged: true };
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const reply = await options.chat(messages);
    const { draft, notApplied } = splitReply(reply);
    const checked = checkSpecDraft(draft, options.isKnownIcon);
    const unchanged = checked.spec ? sameSpec(before, checked.spec) : false;
    const found = [
      ...checked.issues,
      ...(checked.spec ? revisionIssues(before, checked.spec, options, notApplied) : []),
      ...(checked.ok && unchanged && notApplied.length === 0 ? [NOTHING_CHANGED] : []),
    ];
    const ok = checked.ok && found.length === 0;
    last = { ...checked, ok, issues: found, attemptIssues: ok ? last.attemptIssues : [...last.attemptIssues, found], attempts: attempt, notApplied, unchanged };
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
    'A note may change the fields of its key snapshot, add a key snapshot next to it or remove it. Keep the names of the key snapshots you keep.',
    'Change only the fields a note names: the guide says which field a note is about. A note about how things look (size, icons, labels) never changes the layout.',
    'Keep the say lines word for word, unless their item is added, removed, renamed or moved: the line goes with its item.',
    'Never make a different change in place of the one asked. When a note, or part of it, cannot be done with the spec\'s fields (a second line of text, arrows, a speed) or is already so, leave that part as it is and list it in notApplied: where (such as 1.2), partly and a short reason the person can act on.',
    'Each note is either carried out or in notApplied, never both. When you carried out only a part of it, set partly to true and name the part that is missing; otherwise partly is false. Use [] when every note was carried out.',
    '',
    'The current spec, as JSON in the shape you answer in:',
    JSON.stringify(toDraft(spec)),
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
  const parsed = notAppliedReplySchema.safeParse(notApplied ?? []);
  return { draft: JSON.stringify(rest), notApplied: parsed.success ? parsed.data : [] };
}

/** Same title, style, length and scenes, ignoring restated defaults. */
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

/** What a revision got wrong against the notes, beyond what a fresh draft is checked for. */
function revisionIssues(before: StoryboardSpec, after: StoryboardSpec, options: Pick<ReviseSpecOptions, 'notes' | 'approved'>, notApplied: readonly NotApplied[]): string[] {
  return [...keptIssues(before, after, options), ...bothIssues(before, after, options.notes, notApplied), ...staleLineIssues(before, after)];
}

/** A key snapshot whose notes are all refused must be unchanged, and one whose note is partly done must not be. */
export function bothIssues(before: StoryboardSpec, after: StoryboardSpec, notes: readonly RevisionNote[], notApplied: readonly NotApplied[]): string[] {
  const refs = new Map(notes.map((note) => [specLabel(note.scene - 1, note.snapshot - 1), note]));
  return [...refs].flatMap(([label, ref]) => {
    const old = snapshotAt(before, ref);
    if (!old) return [];
    const entries = notApplied.filter((entry) => entry.where.match(/\d+\.\d+/)?.[0] === label);
    const asked = notes.filter((note) => note.scene === ref.scene && note.snapshot === ref.snapshot).length;
    const scene = after.scenes[ref.scene - 1]?.snapshots ?? [];
    const isSameCount = scene.length === before.scenes[ref.scene - 1]?.snapshots.length;
    const revised = scene.find((snapshot) => snapshot.name === old.name) ?? (isSameCount ? scene[ref.snapshot - 1] : undefined);
    const isChanged = !revised || changedFields(old, revised).length > 0;
    if (isChanged && entries.filter((entry) => !entry.partly).length >= asked) {
      return [`${label} changed, but its note is in notApplied. Undo the change, or remove the entry, or set partly to true and name the part that is missing`];
    }
    // A note may also be carried out by a key snapshot added next to this one, or one removed.
    if (!isChanged && isSameCount && entries.some((entry) => entry.partly)) {
      return [`${label} did not change, but its note is in notApplied with partly true. Carry out the part that can be done, or set partly to false`];
    }
    return [];
  });
}

/** One by one, each line is spoken as its item appears: when the items move, their lines move with them. */
export function staleLineIssues(before: StoryboardSpec, after: StoryboardSpec): string[] {
  const old = castSpec(before).pictures;
  return castSpec(after).pictures.flatMap((scene, sceneIndex) =>
    scene.flatMap((picture) => {
      const match = old[sceneIndex]?.find((each) => each.snapshot.name === picture.snapshot.name);
      const line = match ? staleLine(match, picture) : -1;
      if (line < 0) return [];
      // `rail-detail` speaks one line before its items.
      const offset = picture.snapshot.say.length - picture.unitLabels.length;
      return [`${picture.label}: the items changed order but the say lines did not; line ${line + offset + 1} is spoken when "${picture.unitLabels[line]}" appears`];
    }),
  );
}

/** The first item that now appears with another one's line, or -1. */
function staleLine(before: CastPicture, after: CastPicture): number {
  const isTogether = [before, after].some((picture) => picture.snapshot.reveal === 'together');
  const hasSameLines = canonical(before.snapshot.say) === canonical(after.snapshot.say);
  const hasSameItems = canonical([...before.unitLabels].sort()) === canonical([...after.unitLabels].sort());
  if (isTogether || !hasSameLines || !hasSameItems || after.snapshot.say.length < after.unitLabels.length) return -1;
  return after.unitLabels.findIndex((label, index) => label !== before.unitLabels[index]);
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

/** The fields of a key snapshot that differ, ignoring one that only writes out its layout's default. */
function changedFields(before: SpecKeySnapshot, after: SpecKeySnapshot): string[] {
  const a = sansDefaults(before) as unknown as Record<string, unknown>;
  const b = sansDefaults(after) as unknown as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  return keys.filter((key) => canonical(a[key]) !== canonical(b[key]));
}

/** A key snapshot with its layout named, and without the fields that only restate a default. */
function sansDefaults(snapshot: SpecKeySnapshot): SpecKeySnapshot {
  const defaults: Partial<SpecKeySnapshot> = { others: 'leave', titleLayout: 'row', lines: false, ...layoutEntry(snapshot)?.defaults };
  const given = Object.entries(snapshot).filter(([key, value]) => value !== defaults[key as keyof SpecKeySnapshot]);
  const layout = layoutOf(snapshot);
  // The entries are the snapshot's own; `items` and `say` are lists, so they always stay.
  return { ...(layout ? { layout } : {}), ...(Object.fromEntries(given) as unknown as SpecKeySnapshot) };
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
