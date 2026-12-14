import { layoutEntry } from '../layouts/catalogue';
import { notAppliedReplySchema } from '../spec-draft';
import { bodyItems, formatStoryboardSpec, layoutOf, parseStoryboardSpec, specLabel, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import { checkNarrationDraft, isChangedWordsIssue } from './check-narration';
import { stripFence, type ChatFn, type ChatMessage } from './generate';
import { SAY_LINES_ARE_LISTS } from './generate-narration';
import { checkSpecDraft, type GenerateSpecResult } from './generate-spec';
import { revealBeats, withMainBeat } from './reveal-beats';
import { oldLookAdvice } from './old-look';
import { drawnWords, isDrawnSame } from './drawn-words';
import { compileStoryboardSpec, withLinesPerBeat } from './from-spec';
import { lostItemIssues, lostSnapshotIssues, removedSnapshots, type RemovedSnapshot } from './lost-snapshots';
import { bareLabelIssues, draftedSpec, lostTextIssues, withOldLines } from './revised-lines';
import { isSceneThere, matchSnapshots, movedIssue, movedSnapshots, type MovedSnapshot } from './moved-snapshots';
import { notedScenes, revisionRequest } from './revision-request';
import { rowCards, withRowAdvice } from './row-cards';
import { spokenSegments } from './segment-marks';
import { linesOf } from './spec-check';
import { castSpec, lookWord, type CastPicture } from './spec-cast';
import type { LookClash } from './spec-cast-types';
import { bringsSame, otherLooks, otherShapes, pictureChanges, revisedOf, revisedScenes } from './spec-compare';
import { eachSnapshot } from './spec-tidy';

export { revisionRequest } from './revision-request';

/**
 * Storyboard spec + review notes → revised spec (KS5). The model gets the spec as
 * JSON (the shape it answers in), the notes named by key snapshot, and the key
 * snapshots that are approved. A revision is accepted only when it compiles,
 * every scene without a note is unchanged, and every approved key snapshot shows the
 * same picture; otherwise the issues go back to the model. A note the spec cannot
 * express comes back in `notApplied` with the reason, so the person is told
 * instead of getting a different change or none. With `keepWords` the model answers in segment
 * numbers and code puts the words in, as for a draft from a given script.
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

/** An approved key snapshot: its picture must come back unchanged. */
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
  /**
   * The words are the author's: the model gets and answers segment numbers, so it can't change one.
   * The truth is the spec as it is now, also what was changed in it by hand. Needs the guide for a
   * given script, and the reply schema `narrationRevisionJsonSchema`.
   */
  keepWords?: boolean;
}

/** What the notes are checked against. */
type KeptOptions = Pick<ReviseSpecOptions, 'notes' | 'approved' | 'feedback' | 'keepWords'>;
type CheckedDraft = Omit<GenerateSpecResult, 'attempts' | 'attemptIssues'>;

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
  /** Key snapshots that are gone with content found nowhere else, whether a note asked for that or not. */
  removed: RemovedSnapshot[];
  /** Key snapshots that changed places although nothing clearly asks for that. */
  moved: MovedSnapshot[];
}

const DEFAULT_ATTEMPTS = 3;

const NOTHING_CHANGED =
  'Nothing changed. Apply each note, or list it in notApplied with the reason (for example: it is already so, or the spec has no field for it).';

export async function reviseStoryboardSpec(options: ReviseSpecOptions): Promise<ReviseSpecResult> {
  const { keepWords = false } = options;
  // Both sides have the lines that the compiler joins as one: the check does the same to a reply.
  const before = keepWords ? withLinesPerBeat(roundTrip(options.spec)) : roundTrip(options.spec);
  const issues = requestIssues(before, options);
  if (issues.length > 0) return { ok: false, attempts: 0, text: null, issues, attemptIssues: [], notApplied: [], unchanged: true, removed: [], moved: [] };
  const maxAttempts = Math.max(1, options.maxAttempts ?? DEFAULT_ATTEMPTS);
  const messages: ChatMessage[] = [
    { role: 'system', content: options.guide },
    { role: 'user', content: revisionRequest(before, options) },
  ];
  let last: ReviseSpecResult = { ok: false, attempts: 0, text: null, issues: ['The model was not called'], attemptIssues: [], notApplied: [], unchanged: true, removed: [], moved: [] };
  let isToldOfLabels = false;
  let isToldOfLostText = false;
  let isToldOfLostSnapshots = false;
  let isToldOfMoves = false;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const reply = await options.chat(messages);
    const { draft, notApplied } = splitReply(before, reply, keepWords);
    const replied = withRoomAdvice(before, withHead(checkedDraft(before, draft, options), before), options);
    // Before the last attempt the model is told instead: it may have done the work and listed the note by mistake.
    const checked = attempt === maxAttempts ? withRefusedKept(before, replied, options, notApplied) : replied;
    const unchanged = checked.spec ? sameSpec(before, checked.spec) : false;
    const drafted = draftedSpec(checked);
    // Told once, and never on the last attempt: it is no reason to lose the revision.
    // The words can't be others with `keepWords`.
    const bareLabels: string[] = drafted && !keepWords && !isToldOfLabels && attempt < maxAttempts ? bareLabelIssues(before, drafted) : [];
    isToldOfLabels ||= bareLabels.length > 0;
    const lostTexts: string[] = drafted && !isToldOfLostText && attempt < maxAttempts ? [...lostTextIssues(before, drafted, options.notes), ...lostItemIssues(before, drafted, options)] : [];
    isToldOfLostText ||= lostTexts.length > 0;
    const lostKeys: string[] = drafted && !isToldOfLostSnapshots && attempt < maxAttempts ? lostSnapshotIssues(before, drafted, options) : [];
    isToldOfLostSnapshots ||= lostKeys.length > 0;
    const moved = checked.spec ? movedIn(before, checked.spec, options) : [];
    // General feedback is about the whole story, its order too. And what is refused has to come back first.
    const mayAsk = !isToldOfMoves && attempt < maxAttempts && !options.feedback?.trim() && checked.spec !== undefined && keptIssues(before, checked.spec, options).length === 0;
    const moves: string[] = mayAsk ? movedIssue(moved) : [];
    isToldOfMoves ||= moves.length > 0;
    const found = [
      ...checked.issues,
      ...bareLabels,
      ...lostTexts,
      ...lostKeys,
      ...moves,
      ...(checked.spec ? revisionIssues(before, checked.spec, options, notApplied) : []),
      // The note may ask for just that, so a repeated answer stands.
      ...(checked.spec && attempt === 1 ? pulledInIssues(before, checked.spec, options) : []),
      ...(checked.ok && unchanged && notApplied.length === 0 ? [NOTHING_CHANGED] : []),
    ];
    const ok = checked.ok && found.length === 0;
    last = { ...checked, ok, issues: found, attemptIssues: ok ? last.attemptIssues : [...last.attemptIssues, found], attempts: attempt, notApplied, unchanged, removed: checked.spec ? removedSnapshots(before, checked.spec, options) : [], moved };
    // A fault of the program: asking again would cost money and change nothing.
    if (last.ok || found.some(isChangedWordsIssue)) return last;
    messages.push(
      { role: 'assistant', content: stripFence(reply) },
      {
        role: 'user',
        content: `That revision has issues:\n${last.issues.map((issue) => `- ${issue}`).join('\n')}\n${keepWords ? `${SAY_LINES_ARE_LISTS}\n` : ''}Fix only what these messages name, and return the whole revised spec as JSON.`,
      },
    );
  }
  return last;
}

/** The draft of a reply, checked as one that a brief gave or as one in segment numbers. */
function checkedDraft(before: StoryboardSpec, draft: string, { isKnownIcon, keepWords }: ReviseSpecOptions): CheckedDraft {
  if (!keepWords) return checkSpecDraft(draft, isKnownIcon, 'revision');
  const { hints: _hints, ...checked } = checkNarrationDraft(draft, spokenSegments(before), { kind: 'revision', ...(isKnownIcon ? { isKnownIcon } : {}) });
  return checked;
}

/** The audience and the takeaway have no place in the draft, so they come from the spec before. */
function withHead(checked: CheckedDraft, { audience, takeaway }: StoryboardSpec): CheckedDraft {
  if (!checked.spec) return checked;
  const spec = { ...checked.spec, ...(audience ? { audience } : {}), ...(takeaway ? { takeaway } : {}) };
  return { ...checked, spec, text: formatStoryboardSpec(spec) };
}

/** Names the look that makes room where a picture has too little, unless what is approved or has no notes would change with it. */
function withRoomAdvice(before: StoryboardSpec, checked: CheckedDraft, options: ReviseSpecOptions): CheckedDraft {
  const after = checked.ok ? undefined : draftedSpec(checked);
  if (!after) return checked;
  const compileOptions = options.isKnownIcon ? { isKnownIcon: options.isKnownIcon } : {};
  const known = keptIssues(before, after, options);
  const roomy = rowCards(after, checked.issues, {
    issuesOf: (each) => compileStoryboardSpec(each, compileOptions).issues,
    isAllowed: (each) => keptIssues(before, each, options).every((issue) => known.includes(issue)),
  });
  return roomy ? { ...checked, issues: withRowAdvice(checked.issues, roomy.places) } : checked;
}

/** The reply's `notApplied` list, and the rest of the reply as the draft to check, with the old line breaks. With `keepWords` there are only numbers, and how they are grouped is the model's answer. */
function splitReply(before: StoryboardSpec, reply: string, keepWords: boolean): { draft: string; notApplied: NotApplied[] } {
  let json: unknown;
  try {
    json = JSON.parse(stripFence(reply));
  } catch {
    return { draft: reply, notApplied: [] };
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) return { draft: reply, notApplied: [] };
  const kept = keepWords ? (json as Record<string, unknown>) : withOldLines(before, json as Record<string, unknown>);
  if (!('notApplied' in kept)) return { draft: JSON.stringify(kept), notApplied: [] };
  const { notApplied, ...rest } = withoutEmptyScenes(kept);
  const parsed = notAppliedReplySchema.safeParse(notApplied ?? []);
  return { draft: JSON.stringify(rest), notApplied: parsed.success ? parsed.data : [] };
}

/** A scene that a move left empty goes away. */
function withoutEmptyScenes(json: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(json.scenes)) return json;
  const isEmpty = (scene: unknown): boolean => typeof scene === 'object' && scene !== null && 'snapshots' in scene && Array.isArray(scene.snapshots) && scene.snapshots.length === 0;
  return { ...json, scenes: json.scenes.filter((scene: unknown) => !isEmpty(scene)) };
}

/** Same title, style, length and scenes, ignoring restated defaults and names given to what had none. */
function sameSpec(before: StoryboardSpec, named: StoryboardSpec): boolean {
  const after = withoutNewNames(before, named);
  const plain = (spec: StoryboardSpec) => canonical({ ...spec, scenes: spec.scenes.map(sceneSansDefaults) });
  return plain(before) === plain(after);
}

function withoutNewNames(before: StoryboardSpec, after: StoryboardSpec): StoryboardSpec {
  return {
    ...after,
    scenes: after.scenes.map((scene, index) => {
      const old = before.scenes[index];
      const snapshots = scene.snapshots.map((snapshot, at) => {
        const { name: _name, ...rest } = snapshot;
        return old?.snapshots[at] && !old.snapshots[at].name ? rest : snapshot;
      });
      return { ...scene, title: old?.title === '' ? '' : scene.title, snapshots };
    }),
  };
}

/** Notes and approvals must name key snapshots the spec has, and the spec must compile: no revision could pass otherwise. */
function requestIssues(spec: StoryboardSpec, options: Pick<ReviseSpecOptions, 'notes' | 'approved' | 'isKnownIcon'>): string[] {
  const issues: string[] = [];
  if (options.notes.length === 0) issues.push('There are no notes to revise from');
  for (const ref of [...options.notes, ...(options.approved ?? [])]) {
    if (!snapshotAt(spec, ref)) issues.push(`Key snapshot ${specLabel(ref.scene - 1, ref.snapshot - 1)} is not in the spec`);
  }
  const compiled = compileStoryboardSpec(spec, options.isKnownIcon ? { isKnownIcon: options.isKnownIcon } : {});
  return [...issues, ...compiled.issues];
}

/**
 * Scenes without notes must come back unchanged, unless there is general feedback, which is
 * about all of them, and approved key snapshots must show the same picture. Where they stand is no
 * reason to refuse (`movedSnapshots`). Writing a look or a default
 * out is fine; a look that comes in from an earlier key snapshot is not. With `keepWords` a picture
 * may take over a segment of one that was removed: it is the same and stays longer, so only the
 * number of its say lines counts.
 */
export function keptIssues(before: StoryboardSpec, after: StoryboardSpec, options: KeptOptions): string[] {
  const [was, now] = options.keepWords ? [withoutWords(before), withoutWords(after)] : [before, after];
  const isKept = (spec: StoryboardSpec): boolean => compileStoryboardSpec(spec).ok && changedKept(was, spec, options, () => undefined).length === 0;
  return changedKept(was, now, options, (pictures, approved, looks) => oldLookAdvice(now, pictures, approved, looks, isKept));
}

/** Stands for the words of a say line. */
const ANY_LINE = 'Any line.';

const withoutWords = (spec: StoryboardSpec): StoryboardSpec => eachSnapshot(spec, (snapshot) => ({ ...snapshot, say: snapshot.say.map(() => ANY_LINE) }));

/** How to keep the old looks of an approved picture, when there is a way. */
type LookAdvice = (pictures: readonly CastPicture[][], approved: CastPicture, looks: ReturnType<typeof otherLooks>) => string | undefined;

function changedKept(before: StoryboardSpec, after: StoryboardSpec, options: Pick<ReviseSpecOptions, 'notes' | 'approved' | 'feedback'>, advise: LookAdvice): string[] {
  const noted = notedScenes(options.notes);
  const { was, now, places, matches } = compared(before, after, options.notes);
  const scenes = before.scenes.flatMap((scene, index) => {
    if (noted.has(index + 1) || options.feedback?.trim()) return [];
    const isThere = isSceneThere(before, after, [was, now], index, { matches, place: places[index], isSame: isSameByItself });
    return isThere ? [] : [`Scene ${index + 1} "${scene.title}" has no notes; return it exactly as it was`];
  });
  const approved = (options.approved ?? []).flatMap((ref) => {
    const old = was[ref.scene - 1]?.[ref.snapshot - 1];
    // It may stand anywhere, as long as it is the same.
    if (!old || now.flat().some((each) => isSamePicture(old, each))) return [];
    const name = old.snapshot.name ? ` "${old.snapshot.name}"` : '';
    const match = matches.get(old) ?? revisedOf(old, was[ref.scene - 1] ?? [], now[places[ref.scene - 1] ?? -1] ?? []);
    if (!match) return [`Key snapshot ${old.label}${name} is approved; keep it${name ? ', under the same name' : ''}`];
    return approvedIssues(old, match, `Key snapshot ${old.label}${name}`, { now: now.flat(), advise: (looks) => advise(now, match, looks) });
  });
  return [...scenes, ...approved];
}

/** The pictures of both specs, and what each scene and key snapshot became. */
function compared(before: StoryboardSpec, after: StoryboardSpec, notes: readonly RevisionNote[]) {
  const [was, now] = [castSpec(before).pictures, castSpec(after).pictures];
  const places = revisedScenes(before, after);
  return { was, now, places, matches: matchSnapshots(was, now, places, notes, isSameByItself) };
}

/** What changed places, unless the words clearly ask for it. */
function movedIn(before: StoryboardSpec, after: StoryboardSpec, options: Pick<ReviseSpecOptions, 'notes' | 'feedback'>): MovedSnapshot[] {
  const { was, now, matches } = compared(before, after, options.notes);
  return movedSnapshots(before, [was, now], matches, options);
}

const isSamePicture = (old: CastPicture, revised: CastPicture): boolean => (old.snapshot.name ?? '') === (revised.snapshot.name ?? '') && pictureChanges(old, revised).length === 0;

/** The same name, and no change of its own. */
const isSameByItself = (old: CastPicture, revised: CastPicture | undefined): boolean =>
  revised !== undefined && (!old.snapshot.name || old.snapshot.name === revised.snapshot.name) && ownChanges(old, revised).length === 0;

/** The fields of a key snapshot that change its picture. Other say lines do not count when an earlier key snapshot changed what is new in it. */
function ownChanges(old: CastPicture, revised: CastPicture): string[] {
  if (pictureChanges(old, revised).length === 0) return [];
  return changedFields(old.written ?? old.snapshot, revised.written ?? revised.snapshot).filter((field) => (field !== 'say' || bringsSame(old, revised)) && (field !== 'name' || Boolean(old.snapshot.name)));
}

/** Why an approved picture is another one now, and how to keep it. */
function approvedIssues(old: CastPicture, revised: CastPicture, where: string, { now, advise }: { now: readonly CastPicture[]; advise: (looks: ReturnType<typeof otherLooks>) => string | undefined }): string[] {
  const changes = pictureChanges(old, revised);
  if (changes.length === 0) return [];
  const own = ownChanges(old, revised);
  // It shows its overview again, so it changes with it, and is reviewed again (`unchangedKeySnapshots`).
  if (own.length === 0 && old.again && revised.again) return [];
  if (own.length > 0) return [`${where} is approved; return it exactly as it was (it changed: ${own.join(', ')})`];
  const { cardsFor } = revised;
  if (cardsFor && old.cardsFor === undefined) return [becameCardsIssue(where, old.label, cardsFor)];
  const shapes = otherShapes(old, revised);
  if (shapes.length > 0) {
    const names = shapes.map((label) => `"${label}"`).join(', ');
    return [`${where} is approved, and ${names} ${shapes.length === 1 ? 'is' : 'are'} drawn in another way there because of what another key snapshot makes of ${shapes.length === 1 ? 'it' : 'them'}. An element has one shape for the whole story: undo that change and list its note in notApplied, with the reason that ${old.label} is approved`];
  }
  const others = otherLooks(old, revised);
  // The picture they come from became cards because of a later one: that one has the way out.
  const source = now.slice(0, now.indexOf(revised)).find(({ cardsFor: clash, items }) => clash && others.some(({ label, now: look }) => look === 'icon-label' && items.some(({ item }) => item.label === label)));
  if (source?.cardsFor && source.cardsFor.where !== revised.label && others.every(({ was }) => was === 'icon-top')) return [becameCardsIssue(where, old.label, source.cardsFor)];
  const looks = others.map(({ label, was, now }) => `"${label}" is ${lookWord(now)} now and was ${lookWord(was)}`);
  const advice = looks.length > 0 ? advise(others) : 'Keep what it takes over from there';
  const what = looks.length > 0 ? looks.join(', ') : `it changed: ${changes.join(', ')}`;
  return [`${where} is approved, and a change in an earlier key snapshot changes its picture too (${what}). ${advice ? `${advice}, or undo` : 'Undo'} the earlier change and list its note in notApplied`];
}

/** It showed its icons over the labels by default, and can't with what another key snapshot makes of one of them. */
function becameCardsIssue(where: string, label: string, { label: item, look, where: later }: LookClash): string {
  const other = look === 'container' ? `Show it in ${later} with layout sidebar, main "${item}" and what it holds as items, or leave` : 'Leave';
  return `${where} is approved with the icons over the labels, and "${item}" can't become ${look === 'container' ? 'a box with items' : lookWord(look)} in ${later} from there. ${other} ${later} without that and list its note in notApplied, with the reason that it needs look icon-label in ${label}, which is approved`;
}

/** What a revision got wrong against the notes, beyond what a fresh draft is checked for. */
function revisionIssues(before: StoryboardSpec, after: StoryboardSpec, options: KeptOptions, notApplied: readonly NotApplied[]): string[] {
  return [...keptIssues(before, after, options), ...bothIssues(before, after, options.notes, notApplied, options.keepWords), ...(options.keepWords ? [] : staleLineIssues(before, after))];
}

/**
 * A key snapshot whose notes are all in `notApplied`, and that changed all the same, goes back to
 * what it was, with its say lines: the undo the model would be asked for. Only when its picture is
 * the old one again, every other picture stays as the reply drew it (a note there may be carried out
 * by a look that comes from here), everything passes, and with `keepWords` no segment is lost or
 * double with it. Never with general feedback, which may ask for that change. Else the reply stays
 * as it is, and is told.
 */
function withRefusedKept<T extends CheckedDraft>(before: StoryboardSpec, checked: T, options: ReviseSpecOptions, notApplied: readonly NotApplied[]): T | CheckedDraft {
  const after = draftedSpec(checked);
  if (!after || options.feedback?.trim() || after.scenes.length !== before.scenes.length || revisedScenes(before, after).some((at, index) => at !== index)) return checked;
  const refused = notedPictures(before, after, options.notes, notApplied, options.keepWords).filter(({ isChanged, isRefused }) => isChanged && isRefused);
  if (refused.length === 0 || refused.some(({ at, isSurelyRefused }) => at === undefined || !isSurelyRefused)) return checked;
  const kept = eachSnapshot(after, (snapshot, scene, index) => {
    const back = refused.find(({ ref, at }) => at === index && ref.scene === scene + 1);
    return back ? (snapshotAt(before, back.ref) ?? snapshot) : snapshot;
  });
  const { audience, takeaway } = before;
  const spec = { ...kept, ...(audience ? { audience } : {}), ...(takeaway ? { takeaway } : {}) };
  // The words are compared on their own: a picture stays the same when its list takes over a segment.
  const picturesOf = (each: StoryboardSpec): CastPicture[][] => castSpec(options.keepWords ? withoutWords(each) : each).pictures;
  const now = picturesOf(spec);
  const isBack = refused.every(({ old, ref, at = -1 }) => {
    const picture = now[ref.scene - 1]?.[at];
    return picture !== undefined && pictureChanges(old, picture).length === 0 && bringsSame(old, picture);
  });
  const others = picturesOf(after).flatMap((scene, sceneIndex) => scene.flatMap((picture, index) => (refused.some(({ ref, at }) => at === index && ref.scene === sceneIndex + 1) ? [] : [{ picture, kept: now[sceneIndex]?.[index] }])));
  const isRestSame = others.every(({ picture, kept: same }) => same !== undefined && pictureChanges(picture, same).length === 0 && bringsSame(picture, same));
  const isValid = isBack && isRestSame && compileStoryboardSpec(spec, options.isKnownIcon ? { isKnownIcon: options.isKnownIcon } : {}).ok && revisionIssues(before, spec, options, notApplied).length === 0 && (!options.keepWords || isSaidAlike(before, spec));
  return isValid ? { ok: true, spec, text: formatStoryboardSpec(spec), issues: [] } : checked;
}

/** Both specs speak the same segments in the same order. */
const isSaidAlike = (before: StoryboardSpec, after: StoryboardSpec): boolean => canonical(spokenSegments(before)) === canonical(spokenSegments(after));

interface NotedPicture {
  ref: KeySnapshotRef;
  old: CastPicture;
  /** Index in its revised scene. Undefined when it is not there any more. */
  at: number | undefined;
  isChanged: boolean;
  /** As many entries of `notApplied` as it has notes say that nothing was done. */
  isRefused: boolean;
  /** Nothing else can be meant: with several notes, the entries may be parts of one, next to a note that was done. */
  isSurelyRefused: boolean;
  isPartly: boolean;
}

/** Each key snapshot with notes, as it was and as it came back. With `keepWords` without its words: one that took over a segment is the same picture, as in `keptIssues`. */
function notedPictures(was: StoryboardSpec, now: StoryboardSpec, notes: readonly RevisionNote[], notApplied: readonly NotApplied[], keepWords = false): NotedPicture[] {
  const [before, after] = keepWords ? [withoutWords(was), withoutWords(now)] : [was, now];
  const refs = new Map(notes.map(({ scene, snapshot }) => [specLabel(scene - 1, snapshot - 1), { scene, snapshot }]));
  const [oldPictures, newPictures] = [castSpec(before).pictures, castSpec(after).pictures];
  const places = revisedScenes(before, after);
  return [...refs].flatMap(([label, ref]) => {
    const [scene, revisedScene] = [oldPictures[ref.scene - 1] ?? [], newPictures[places[ref.scene - 1] ?? -1] ?? []];
    const old = scene[ref.snapshot - 1];
    if (!old) return [];
    const entries = notApplied.filter((entry) => entry.where.match(/\d+\.\d+/)?.[0] === label);
    const asked = notes.filter((note) => note.scene === ref.scene && note.snapshot === ref.snapshot).length;
    const revised = revisedOf(old, scene, revisedScene) ?? (scene.length === revisedScene.length ? revisedScene[ref.snapshot - 1] : undefined);
    const isPartly = entries.some((entry) => entry.partly);
    const isRefused = entries.filter((entry) => !entry.partly).length >= asked;
    return [{ ref, old, at: revised && revisedScene.indexOf(revised), isChanged: !revised || ownChanges(old, revised).length > 0, isRefused, isSurelyRefused: isRefused && !isPartly && asked === 1, isPartly }];
  });
}

/** A key snapshot whose notes are all refused must not change by itself, and a note that is partly done must have changed something. */
export function bothIssues(before: StoryboardSpec, after: StoryboardSpec, notes: readonly RevisionNote[], notApplied: readonly NotApplied[], keepWords = false): string[] {
  const isUnchanged = sameSpec(before, after);
  return notedPictures(before, after, notes, notApplied, keepWords).flatMap(({ old: { label }, isChanged, isRefused, isPartly }) => {
    if (isChanged && isRefused) {
      return [`${label} changed, but its note is in notApplied. Undo the change, or remove the entry, or set partly to true and name the part that is missing`];
    }
    // A note may also be carried out in another key snapshot: the one an element comes from, or one added or removed.
    if (isUnchanged && isPartly) {
      return [`${label} did not change, but its note is in notApplied with partly true. Carry out the part that can be done, or set partly to false`];
    }
    return [];
  });
}

/**
 * A note about an element that only stays from an approved key snapshot cannot be
 * carried out where the note stands. Listing the element among the items there
 * moves it into their row, which nobody asked for.
 */
export function pulledInIssues(before: StoryboardSpec, after: StoryboardSpec, { notes, approved = [] }: Pick<ReviseSpecOptions, 'notes' | 'approved'>): string[] {
  const isApproved = (ref: KeySnapshotRef): boolean => approved.some((each) => each.scene === ref.scene && each.snapshot === ref.snapshot);
  const places = revisedScenes(before, after);
  const refs = before.scenes.flatMap((scene, index) => scene.snapshots.map((_, at) => ({ scene: index + 1, snapshot: at + 1 })));
  return refs.flatMap((ref, index) => {
    const old = snapshotAt(before, ref);
    if (!old || old.others !== 'keep' || isApproved(ref) || !notes.some((note) => note.scene === ref.scene && note.snapshot === ref.snapshot)) return [];
    // Latest first, back to the key snapshot that cleared the screen.
    const earlier = refs.slice(0, index).reverse();
    const cleared = earlier.findIndex((each) => snapshotAt(before, each)?.others !== 'keep');
    const sources = earlier.slice(0, cleared + 1).filter(isApproved);
    const revised = after.scenes[places[ref.scene - 1] ?? -1]?.snapshots.find((snapshot) => (snapshot.name || undefined) === (old.name || undefined));
    const placed = (revised?.at ?? []).map(({ label }) => label.toLowerCase());
    const added = (revised ? bodyItems(revised) : []).filter(({ label }) => !lists(old, label) && !placed.includes(label.toLowerCase()));
    return added.flatMap(({ label }) => {
      const source = sources.find((each) => lists(snapshotAt(before, each), label));
      if (!source) return [];
      const [here, there] = [ref, source].map((each) => specLabel(each.scene - 1, each.snapshot - 1));
      return [`${here}: "${label}" stays from ${there}, which is approved, and listing it here moves it in among the items. If the note asks for that, return the same answer again. Otherwise take it out and list the note in notApplied, with the reason that ${there} is approved`];
    });
  });
}

/** The key snapshot names the label itself, in its title, as main or among its items. */
function lists(snapshot: SpecKeySnapshot | undefined, label: string): boolean {
  const items = snapshot ? [...(snapshot.title ?? []), ...(snapshot.main ? [snapshot.main] : []), ...bodyItems(snapshot)] : [];
  return items.some((item) => item.label.toLowerCase() === label.toLowerCase());
}

/** One by one, each line is spoken as its item appears: when the items move, their lines move with them. */
export function staleLineIssues(before: StoryboardSpec, after: StoryboardSpec): string[] {
  const was = castSpec(before).pictures;
  const places = revisedScenes(before, after);
  return castSpec(after).pictures.flatMap((scene, sceneIndex) =>
    scene.flatMap((picture) => {
      const old = was[places.indexOf(sceneIndex)] ?? [];
      const match = old.find((each) => revisedOf(each, old, scene) === picture);
      const stale = match && staleLine(match, picture);
      return stale ? [`${picture.label}: the items changed order but the say lines did not; line ${stale.line} is spoken when "${stale.label}" appears`] : [];
    }),
  );
}

/** A line for the camera move comes before those of the items. */
const linesBefore = (picture: CastPicture): number => (linesOf(picture).move === undefined ? 0 : 1);

/** The labels each line brings in, when they come one by one. */
function spokenLabels(picture: CastPicture): string[] | undefined {
  if (picture.snapshot.reveal === 'together') return undefined;
  return withMainBeat(picture.main?.isNew === true, picture.snapshot.say.length - linesBefore(picture), (count) => revealBeats(picture.arrivals, count))?.map((labels) => canonical(labels));
}

/** The first line (from 1) that is now spoken with another item, and that item. */
function staleLine(before: CastPicture, after: CastPicture): { line: number; label: string } | undefined {
  const [was, now] = [spokenLabels(before), spokenLabels(after)];
  if (!was || !now || canonical(before.snapshot.say) !== canonical(after.snapshot.say)) return undefined;
  if (canonical([...was].sort()) !== canonical([...now].sort())) return undefined;
  const at = now.findIndex((labels, index) => labels !== was[index]);
  return at < 0 ? undefined : { line: at + linesBefore(after) + 1, label: (JSON.parse(now[at] ?? '[]') as string[])[0] ?? '' };
}

/** For each key snapshot of `after`, the key snapshot of `before` that shows the same picture, if any (same name, in its scene or else in another). Words that are larger, smaller or somewhere else because of another key snapshot are no reason to refuse a revision, but the picture is reviewed again. */
export function unchangedKeySnapshots(before: StoryboardSpec, after: StoryboardSpec): Map<string, KeySnapshotRef> {
  const [was, now] = [castSpec(before).pictures, castSpec(after).pictures];
  const [drawn, redrawn] = [wordsByLabel(before, was), wordsByLabel(after, now)];
  const places = revisedScenes(before, after);
  const isSame = (old: CastPicture, match: CastPicture): boolean => pictureChanges(old, match).length === 0 && isDrawnSame(drawn.get(old.label), redrawn.get(match.label));
  const inScene = was.map((scene, index) => scene.map((old) => revisedOf(old, scene, now[places[index] ?? -1] ?? [])).map((match, at) => (match && isSame(scene[at] as CastPicture, match) ? match : undefined)));
  return was.reduce<Map<string, KeySnapshotRef>>((kept, scene, index) => scene.reduce((known, old, at) => {
    const isFree = ({ label }: CastPicture): boolean => !known.has(label) && !inScene.flat().some((match) => match?.label === label);
    const match = inScene[index]?.[at] ?? now.flat().find((each) => isFree(each) && isSamePicture(old, each) && isSame(old, each));
    return match ? new Map([...known, [match.label, { scene: index + 1, snapshot: at + 1 }]]) : known;
  }, kept), new Map());
}

const wordsByLabel = (spec: StoryboardSpec, pictures: readonly CastPicture[][]): Map<string, ReturnType<typeof drawnWords>[number]> => {
  const labels = pictures.flat().map(({ label }) => label);
  return new Map(drawnWords(spec).flatMap((words, index) => (labels[index] === undefined ? [] : [[labels[index], words]])));
};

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
  // The default of `mainLook` is for a new main: one on screen keeps its look, so writing it out may change it.
  const { mainLook: _mainLook, ...layoutDefaults } = layoutEntry(snapshot)?.defaults ?? {};
  // With a camera move, `others: leave` drops what is pinned.
  const defaults: Partial<SpecKeySnapshot> = { ...(snapshot.via ? {} : { others: 'leave' as const }), titleLayout: 'row', lines: false, numbers: false, direction: 'across', ...layoutDefaults };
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
