import { layoutEntry } from '../layouts/catalogue';
import { notAppliedReplySchema, toDraft } from '../spec-draft';
import { LINE_BREAK } from '../speech';
import { bodyItems, formatStoryboardSpec, layoutOf, parseStoryboardSpec, specLabel, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import { stripFence, type ChatFn, type ChatMessage } from './generate';
import { checkSpecDraft, type GenerateSpecResult } from './generate-spec';
import { revealBeats, withMainBeat } from './reveal-beats';
import { oldLookAdvice } from './old-look';
import { drawnWords, isDrawnSame } from './drawn-words';
import { compileStoryboardSpec } from './from-spec';
import { lostItemIssues, lostSnapshotIssues, removedSnapshots, type RemovedSnapshot } from './lost-snapshots';
import { bareLabelIssues, draftedSpec, lostTextIssues, withOldLines } from './revised-lines';
import { isSceneThere, matchSnapshots, movedIssue, movedSnapshots, type MovedSnapshot } from './moved-snapshots';
import { rowCards, withRowAdvice } from './row-cards';
import { linesOf } from './spec-check';
import { castSpec, lookWord, type CastPicture } from './spec-cast';
import type { LookClash } from './spec-cast-types';
import { bringsSame, otherLooks, otherShapes, pictureChanges, revisedOf, revisedScenes } from './spec-compare';
import { eachSnapshot } from './spec-tidy';

/**
 * Storyboard spec + review notes → revised spec (KS5). The model gets the spec as
 * JSON (the shape it answers in), the notes named by key snapshot, and the key
 * snapshots that are approved. A revision is accepted only when it compiles,
 * every scene without a note is unchanged, and every approved key snapshot shows the
 * same picture; otherwise the issues go back to the model. A note the spec cannot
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
  /** Key snapshots that are gone with content found nowhere else, whether a note asked for that or not. */
  removed: RemovedSnapshot[];
  /** Key snapshots that changed places although nothing clearly asks for that. */
  moved: MovedSnapshot[];
}

const DEFAULT_ATTEMPTS = 3;

const NOTHING_CHANGED =
  'Nothing changed. Apply each note, or list it in notApplied with the reason (for example: it is already so, or the spec has no field for it).';

export async function reviseStoryboardSpec(options: ReviseSpecOptions): Promise<ReviseSpecResult> {
  const before = roundTrip(options.spec);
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
    const { draft, notApplied } = splitReply(before, reply);
    const replied = withRoomAdvice(before, withHead(checkSpecDraft(draft, options.isKnownIcon, 'revision'), before), options);
    // Before the last attempt the model is told instead: it may have done the work and listed the note by mistake.
    const checked = attempt === maxAttempts ? withRefusedKept(before, replied, options, notApplied) : replied;
    const unchanged = checked.spec ? sameSpec(before, checked.spec) : false;
    const drafted = draftedSpec(checked);
    // Told once, and never on the last attempt: it is no reason to lose the revision.
    const bareLabels: string[] = drafted && !isToldOfLabels && attempt < maxAttempts ? bareLabelIssues(before, drafted) : [];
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
    last = { ...checked, ok, issues: found, attemptIssues: ok ? last.attemptIssues : [...last.attemptIssues, found], attempts: attempt, notApplied, unchanged, removed: checked.spec ? removedSnapshots(before, checked.spec) : [], moved };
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

/** The audience and the takeaway have no place in the draft, so they come from the spec before. */
function withHead(checked: ReturnType<typeof checkSpecDraft>, { audience, takeaway }: StoryboardSpec): ReturnType<typeof checkSpecDraft> {
  if (!checked.spec) return checked;
  const spec = { ...checked.spec, ...(audience ? { audience } : {}), ...(takeaway ? { takeaway } : {}) };
  return { ...checked, spec, text: formatStoryboardSpec(spec) };
}

/** Names the look that makes room where a picture has too little, unless what is approved or has no notes would change with it. */
function withRoomAdvice(before: StoryboardSpec, checked: ReturnType<typeof checkSpecDraft>, options: ReviseSpecOptions): ReturnType<typeof checkSpecDraft> {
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

/** Told only where a say line has a break, so any other request stays as it was. */
const KEEP_BREAKS =
  'A line break inside a say line means that the picture stays while the next part is said. Keep these breaks where they are, unless a note asks for another picture there.';

/** The prompt: what to change, what to keep, and the current spec as JSON. */
export function revisionRequest(spec: StoryboardSpec, options: Pick<ReviseSpecOptions, 'notes' | 'approved' | 'feedback'>): string {
  const noted = notedScenes(options.notes);
  const untouched = spec.scenes.map((_, index) => index + 1).filter((scene) => !noted.has(scene));
  const approved = (options.approved ?? []).map((ref) => specLabel(ref.scene - 1, ref.snapshot - 1));
  const hasBreak = spec.scenes.some(({ snapshots }) => snapshots.some(({ say }) => say.some((line) => LINE_BREAK.test(line))));
  return [
    'Revise this storyboard spec. Apply each note below; change nothing the notes do not ask for.',
    '',
    'Notes, by key snapshot (1.2 is scene 1, key snapshot 2; 1.2b is the second interim step leading to it):',
    ...options.notes.map(noteLine),
    ...(options.feedback?.trim() ? ['', `General feedback on the whole story: ${options.feedback.trim()}`] : []),
    '',
    'Keep exactly as they are, word for word:',
    `- approved key snapshots: ${approved.length > 0 ? approved.join(', ') : 'none'};`,
    `- scenes without notes: ${untouched.length > 0 ? untouched.join(', ') : 'none'}${untouched.length > 0 && options.feedback?.trim() ? ', except for what the general feedback asks for' : ''}.`,
    'An element keeps its look, so a new look in one key snapshot also shows in the next ones. When one of those is approved, write the old look out in it, or where the element gets the new one.',
    'A note may change the fields of its key snapshot, add a key snapshot next to it or remove it. Keep the names of the key snapshots you keep, and return every one that no note asks to remove, with its items and say lines.',
    'A note such as "zoom in", "go back to the overview" or "give this its own space" is about via. When a note is not about the camera, via and zoomInto stay as they are.',
    'A key snapshot with via back and nothing listed shows its overview again: a note about the picture there ("make the hub bigger here") lists the whole overview in it, with the change. The overview itself stays as it is.',
    'Change only the fields a note names: the guide says which field a note is about ("as an org chart" is layout tree, "equal width" is widths 50 and 50). A note about how things look (size, icons, labels) never changes the layout; one about where a thing stands may: alone in the middle of the screen is layout center without widths, in the middle of one side is the main of a sidebar, in the middle with the others around it stays a ring.',
    'A note that moves a key snapshot or a scene ("this first", "put this in part 2") changes only where it stands: return it there as it is. Say lines and the other key snapshots stay as they are, and a scene that gets empty goes away.',
    'Keep the say lines word for word, unless their item is added, removed, renamed or moved (the line goes with its item) or the line says the opposite of the change: a line "is in progress" of an item that is blocked now is rewritten. An item moved to another column, row or box takes its subItems and its line along.',
    ...(hasBreak ? [KEEP_BREAKS] : []),
    'Never make a different change in place of the one asked. When a note, or part of it, cannot be done with the spec\'s fields (a place by coordinates, a speed, points beside their item instead of under it) or is already so, leave that part as it is and list it in notApplied: where (such as 1.2), partly and a short reason the person can act on.',
    'In a timeline the caption is above the line and the label below it. To swap above and below, swap label and caption of every stop, and write the new label in bigger and in every key snapshot of the scene that lists the stop. When a stop is also in an approved key snapshot or in a scene without notes, the swap cannot be done: list the note in notApplied.',
    'Leaving out arrows is lines false, which takes the whole line away: a sequence, sides or cycle has no plain lines. When the note wants lines without arrows, do that and list it in notApplied with partly true.',
    'A note about places, size or looks never turns a sentence into a bare label.',
    'When the field a note needs is in an approved key snapshot, list the note in notApplied and say which one is approved. Never add the element to another key snapshot to get a similar effect. An element that others "keep" holds there got its place in an earlier key snapshot: change it in that one.',
    'Each note is either carried out or in notApplied, never both. Read a note part by part: when one part cannot be done, such as "behind the text", always list it, with partly true and the part that is missing named; otherwise partly is false. Use [] when every note was carried out.',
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

/** The reply's `notApplied` list, and the rest of the reply, with the old line breaks, as the draft to check. */
function splitReply(before: StoryboardSpec, reply: string): { draft: string; notApplied: NotApplied[] } {
  let json: unknown;
  try {
    json = JSON.parse(stripFence(reply));
  } catch {
    return { draft: reply, notApplied: [] };
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) return { draft: reply, notApplied: [] };
  const kept = withOldLines(before, json as Record<string, unknown>);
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
 * out is fine; a look that comes in from an earlier key snapshot is not.
 */
export function keptIssues(before: StoryboardSpec, after: StoryboardSpec, options: Pick<ReviseSpecOptions, 'notes' | 'approved' | 'feedback'>): string[] {
  const isKept = (spec: StoryboardSpec): boolean => compileStoryboardSpec(spec).ok && changedKept(before, spec, options, () => undefined).length === 0;
  return changedKept(before, after, options, (pictures, approved, looks) => oldLookAdvice(after, pictures, approved, looks, isKept));
}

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
function revisionIssues(before: StoryboardSpec, after: StoryboardSpec, options: Pick<ReviseSpecOptions, 'notes' | 'approved' | 'feedback'>, notApplied: readonly NotApplied[]): string[] {
  return [...keptIssues(before, after, options), ...bothIssues(before, after, options.notes, notApplied), ...staleLineIssues(before, after)];
}

/**
 * A key snapshot whose notes are all in `notApplied`, and that changed all the same, goes back to
 * what it was, with its say lines: the undo the model would be asked for. Only when its picture is
 * the old one again, every other picture stays as the reply drew it (a note there may be carried out
 * by a look that comes from here) and everything passes. Never with general feedback, which may ask
 * for that change. Else the reply stays as it is, and is told.
 */
function withRefusedKept<T extends ReturnType<typeof checkSpecDraft>>(before: StoryboardSpec, checked: T, options: ReviseSpecOptions, notApplied: readonly NotApplied[]): T | ReturnType<typeof checkSpecDraft> {
  const after = draftedSpec(checked);
  if (!after || options.feedback?.trim() || after.scenes.length !== before.scenes.length || revisedScenes(before, after).some((at, index) => at !== index)) return checked;
  const refused = notedPictures(before, after, options.notes, notApplied).filter(({ isChanged, isRefused }) => isChanged && isRefused);
  if (refused.length === 0 || refused.some(({ at, isSurelyRefused }) => at === undefined || !isSurelyRefused)) return checked;
  const kept = eachSnapshot(after, (snapshot, scene, index) => {
    const back = refused.find(({ ref, at }) => at === index && ref.scene === scene + 1);
    return back ? (snapshotAt(before, back.ref) ?? snapshot) : snapshot;
  });
  const { audience, takeaway } = before;
  const spec = { ...kept, ...(audience ? { audience } : {}), ...(takeaway ? { takeaway } : {}) };
  const now = castSpec(spec).pictures;
  const isBack = refused.every(({ old, ref, at = -1 }) => {
    const picture = now[ref.scene - 1]?.[at];
    return picture !== undefined && pictureChanges(old, picture).length === 0 && bringsSame(old, picture);
  });
  const others = castSpec(after).pictures.flatMap((scene, sceneIndex) => scene.flatMap((picture, index) => (refused.some(({ ref, at }) => at === index && ref.scene === sceneIndex + 1) ? [] : [{ picture, kept: now[sceneIndex]?.[index] }])));
  const isRestSame = others.every(({ picture, kept: same }) => same !== undefined && pictureChanges(picture, same).length === 0 && bringsSame(picture, same));
  const isValid = isBack && isRestSame && compileStoryboardSpec(spec, options.isKnownIcon ? { isKnownIcon: options.isKnownIcon } : {}).ok && revisionIssues(before, spec, options, notApplied).length === 0;
  return isValid ? { ok: true, spec, text: formatStoryboardSpec(spec), issues: [] } : checked;
}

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

/** Each key snapshot with notes, as it was and as it came back. */
function notedPictures(before: StoryboardSpec, after: StoryboardSpec, notes: readonly RevisionNote[], notApplied: readonly NotApplied[]): NotedPicture[] {
  const refs = new Map(notes.map(({ scene, snapshot }) => [specLabel(scene - 1, snapshot - 1), { scene, snapshot }]));
  const [was, now] = [castSpec(before).pictures, castSpec(after).pictures];
  const places = revisedScenes(before, after);
  return [...refs].flatMap(([label, ref]) => {
    const [scene, revisedScene] = [was[ref.scene - 1] ?? [], now[places[ref.scene - 1] ?? -1] ?? []];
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
export function bothIssues(before: StoryboardSpec, after: StoryboardSpec, notes: readonly RevisionNote[], notApplied: readonly NotApplied[]): string[] {
  const isUnchanged = sameSpec(before, after);
  return notedPictures(before, after, notes, notApplied).flatMap(({ old: { label }, isChanged, isRefused, isPartly }) => {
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
