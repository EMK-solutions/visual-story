import { layoutEntry } from '../layouts/catalogue';
import { viaName } from '../layouts/via';
import { keySnapshotGroups, storylineOutline } from '../outline';
import { bodyItems, bodyLists, layoutOf, specLabel, type SpecKeySnapshot, type SpecSize, type StoryboardSpec } from '../storyboard-spec';
import { joinLines } from '../speech';
import type { Project } from '../types';
import type { GridCell, PlaceBody, PlaceForm, PlaceShape, PlaceStep } from './place-types';
import { compileScript, ScriptError, type ScriptScene, type StoryScript, type VerbStep } from './script';
import { castSpec, type Cast, type CastBodyItem, type CastMention, type CastPicture } from './spec-cast';
import { checkPictures, isPlainReturn, isSilent, linesOf, oldPatternIssues, originOf } from './spec-check';
import { withoutMarks } from './spec-marks';
import { eachSnapshot as changeEach } from './spec-tidy';
import { DIVIDER_ID, DIVIDER_LABEL, dividerElements } from './spec-divider';

/**
 * Compiles a storyboard spec into a story script, deterministically. Each key
 * snapshot is a whole picture and becomes one `place` step, which computes every box
 * and derives the motion; the steps that lead to it are interim snapshots. A `via`
 * puts a camera step before it. So each key snapshot of the spec is exactly one key
 * snapshot of the story.
 */

export interface CompileSpecOptions {
  id?: string;
  /** Receives `lucide:<name>`. */
  isKnownIcon?: (icon: string) => boolean;
}

export type SpecCompileResult =
  | { ok: true; script: StoryScript; project: Project; issues: [] }
  | { ok: false; script: StoryScript | null; issues: string[] };

export function compileStoryboardSpec(spec: StoryboardSpec, options: CompileSpecOptions = {}): SpecCompileResult {
  const early = [...shapeIssues(spec), ...eachSnapshot(spec, oldPatternIssues)];
  if (early.length > 0) return failed(early);
  const cast = withDivider(castSpec(spec));
  const issues = [...cast.issues, ...unknownIcons(spec, options), ...checkPictures(cast.pictures)];
  if (issues.length > 0) return failed(issues);
  const steps = cast.pictures.map((scene) => scene.map((picture) => stepsOf(picture, cast)));
  const script: StoryScript = {
    id: options.id ?? 'from-spec',
    title: spec.title,
    intent: `Storyboard spec: ${spec.title}`,
    elements: cast.elements,
    scenes: spec.scenes.map((scene, index): ScriptScene => ({ title: scene.title, steps: (steps[index] ?? []).flat() })),
  };
  const origins = cast.pictures.map((scene, sceneIndex) => scene.flatMap((picture, index) => (steps[sceneIndex]?.[index] ?? []).map(() => picture)));
  return compiled(spec, script, cast, origins);
}

/** The cast with the one element no spec names. */
function withDivider(cast: Cast): Cast {
  const elements = dividerElements(cast);
  return elements.length === 0 ? cast : { ...cast, elements: [...cast.elements, ...elements], labelOf: new Map([...cast.labelOf, ...elements.map(({ id }): [string, string] => [id, DIVIDER_LABEL])]) };
}

/** Every issue once, in order. */
const failed = (issues: readonly string[], script: StoryScript | null = null): SpecCompileResult => ({ ok: false, script, issues: [...new Set(issues)] });

const eachSnapshot = (spec: StoryboardSpec, check: (label: string, snapshot: SpecKeySnapshot) => string[]): string[] =>
  spec.scenes.flatMap((scene, sceneIndex) => scene.snapshots.flatMap((snapshot, index) => check(specLabel(sceneIndex, index), snapshot)));

function shapeIssues(spec: StoryboardSpec): string[] {
  return [
    ...(spec.title ? [] : ['The spec needs a "# title" line']),
    ...(spec.scenes.length > 0 ? [] : ['The spec needs at least one "## scene"']),
    ...spec.scenes.flatMap((scene, index) => (scene.snapshots.length > 0 ? [] : [`scene ${index + 1} "${scene.title}": add at least one "### Key snapshot"`])),
  ];
}

function unknownIcons(spec: StoryboardSpec, { isKnownIcon }: CompileSpecOptions): string[] {
  if (!isKnownIcon) return [];
  return eachSnapshot(spec, (label, snapshot) => {
    const items = [...(snapshot.title ?? []), ...(snapshot.main ? [snapshot.main] : []), ...(snapshot.headers ?? []), ...bodyItems(snapshot).flatMap((item) => [item, ...(item.subItems ?? [])])];
    return items.flatMap((item) => (item.icon && !isKnownIcon(item.icon) ? [`${label}: icon "${item.icon.replace(/^lucide:/, '')}" of "${item.label}" does not exist`] : []));
  });
}

function stepsOf(picture: CastPicture, cast: Cast): VerbStep[] {
  const all = cast.pictures.flat();
  const at = all.indexOf(picture);
  const [line] = picture.snapshot.say;
  if (isPlainReturn(picture, all)) return [{ verb: 'back', ...(line === undefined ? silentReturn(picture, all[at + 1]) : { line }), why: whyOf(picture) }];
  const before = all[at - 1];
  const isAfterSilence = before !== undefined && isSilent(before, all);
  const alone = zoomAlone(picture, before, isAfterSilence);
  if (alone) return [alone];
  return [...cameraSteps(picture, isAfterSilence), { verb: 'place', ...placeStep(picture, bringsMoreLater(picture, cast) || changesABox(picture)), ...(isAfterSilence ? promptPlace(picture) : {}), ...(isSilent(picture, all) ? silentReturn(picture, all[at + 1], before) : {}) }];
}

/** The element a zoom moves into fills this share of the view. */
const ZOOM_FILL = 0.5;
/** The share for an element that is the whole picture. */
const ALONE_FILL: Readonly<Record<SpecSize, number>> = { small: 0.35, normal: 0.5, large: 0.65, hero: 0.8 };
/** A camera move nobody speaks over is shorter: with the beat after it, the first word comes within 2.5 s. */
const SILENT_MOVE_SECONDS = 1.1;

/** The move back to a picture nobody speaks over, the rest there, and the next camera move: with them the next word comes after about 2.5 s. */
const SILENT_RETURN = { seconds: 1, rest: 0.4, shortRest: 0.1, spokenMove: 1.1, silentMove: 0.8 };
/** The same where the camera stays before and after it. `bright`: all that was faded is as it was again, which is quickly done; with the next highlight the pause is under 2 s. */
const SILENT_PLACE = { seconds: 0.8, rest: 0.3, bright: { seconds: 0.6, rest: 0.45 }, highlight: 0.9 };

/** A picture after a silent one, with the camera where it was, does all in its first beat where something stays: the audience has waited already. */
function promptPlace({ camera, snapshot, title, main, items }: CastPicture): { pace?: 'quick'; seconds?: number } {
  const stays = [...title, ...(main ? [main] : []), ...items].some(({ isNew }) => !isNew);
  if (camera || !stays) return {};
  return { pace: 'quick', ...(snapshot.others === 'dim' && snapshot.say.length === 1 ? { seconds: SILENT_PLACE.highlight } : {}) };
}

/** A silent `back`, or a silent picture of what is on screen. What follows may take its time too before the first word: then the picture hardly rests. The last picture of a story stays a little longer. */
function silentReturn(picture: CastPicture, next: CastPicture | undefined, before?: CastPicture): { seconds?: number; rest?: number } {
  if (!next) return {};
  if (!picture.camera && !next.camera) {
    const { seconds, rest } = before?.snapshot.others === 'dim' ? SILENT_PLACE.bright : SILENT_PLACE;
    return { seconds, rest };
  }
  const speaksOnLanding = zoomAlone(next, picture) !== undefined || cameraSteps(next).some((step) => 'line' in step);
  return { seconds: SILENT_RETURN.seconds, rest: speaksOnLanding ? SILENT_RETURN.rest : SILENT_RETURN.shortRest };
}

/** An element on screen, or what holds it, is dim in this picture: a camera move alone would show it so. */
function isDimIn(picture: CastPicture | undefined, id: string): boolean {
  if (!picture) return false;
  const { snapshot, title, main, headers, items, dimmed, pinned = [] } = picture;
  const owner = [...title, ...(main ? [main] : []), ...headers, ...items].find((mention) => mention.id === id)?.id ?? items.find(({ holdIds }) => holdIds.includes(id))?.id;
  return owner === undefined ? snapshot.others === 'dim' && !pinned.includes(id) : dimmed.includes(owner);
}

/** The element that a zoom shows alone, as it looks already. Undefined for any other picture. */
function shownAlone(picture: CastPicture, before: CastPicture | undefined): string | undefined {
  const { camera, snapshot, title, main, items, leaving, shapes } = picture;
  const [item] = items;
  if (camera?.move !== 'zoom' || camera.into === undefined || layoutOf(snapshot) !== 'center' || title.length > 0 || main || item?.id !== camera.into) return undefined;
  const isChanged = item.form !== undefined || item.isCaptionNew === true || item.isStatusNew === true || item.newChildren.length > 0 || picture.marks.quiet[item.id] !== undefined || Object.keys(leaving).length + Object.keys(shapes).length > 0;
  return isChanged || isDimIn(before?.again ?? before, camera.into) ? undefined : camera.into;
}

/** A zoom that shows its element alone: the camera move is the whole picture, and all its lines are spoken over it. */
function zoomAlone(picture: CastPicture, before: CastPicture | undefined, isAfterSilence = false): VerbStep | undefined {
  const { camera, snapshot } = picture;
  const into = shownAlone(picture, before);
  if (!camera || into === undefined) return undefined;
  const carry = camera.carry.length > 0 ? { carry: camera.carry } : {};
  return { verb: 'zoom', into, fill: ALONE_FILL[snapshot.size ?? 'normal'], fadeFirst: true, ...carry, ...(isAfterSilence ? { seconds: SILENT_RETURN.spokenMove } : {}), line: joinLines(snapshot.say), why: whyOf(picture) };
}

/** The camera move before a picture, as an interim snapshot. It takes along what stays. */
function cameraSteps(picture: CastPicture, isAfterSilence = false): VerbStep[] {
  const { camera } = picture;
  if (!camera) return [];
  const line = landsOnNothing(picture) ? undefined : linesOf(picture).move;
  const shared = { ...(line === undefined ? { seconds: isAfterSilence ? SILENT_RETURN.silentMove : SILENT_MOVE_SECONDS } : { line, ...(isAfterSilence ? { seconds: SILENT_RETURN.spokenMove } : {}) }), interim: true, why: whyOf(picture) };
  const carry = camera.carry.length > 0 ? { carry: camera.carry } : {};
  switch (camera.move) {
    case 'zoom':
      return camera.into === undefined ? [] : [{ verb: 'zoom', into: camera.into, fill: ZOOM_FILL, fadeFirst: true, ...carry, ...shared }];
    case 'move-on':
      return [{ verb: 'travel', to: 'right', ...carry, ...shared }];
    case 'back':
      return [{ verb: 'back', copy: true, ...shared }];
  }
}

/** After a move on that takes nothing along, the line for the move waits until there is something to see: the title and `main`, or else the first item, which goes on with its own line. */
const landsOnNothing = ({ camera }: CastPicture): boolean => camera?.move === 'move-on' && camera.carry.length === 0;

function landingLines(picture: CastPicture): Pick<PlaceStep, 'lines' | 'opening'> {
  const { move, lines } = linesOf(picture);
  if (move === undefined || !landsOnNothing(picture)) return { lines };
  return landsOnItem(picture) ? { lines: [joinLines([move, ...lines.slice(0, 1)]), ...lines.slice(1)] } : { opening: move, lines };
}

/** The line for the move goes on with that of the first item: there is nothing else to see. */
const landsOnItem = (picture: CastPicture): boolean => landsOnNothing(picture) && linesOf(picture).move !== undefined && picture.title.length === 0 && picture.main === undefined;

/**
 * The spec with one say line where the compiler would join several with a space: all lines of a zoom
 * that shows its element alone, and the first two where a move on lands on its first item. They are
 * joined with a line break, so each stays a speech segment of its own, also when the spec text is
 * compiled again later. For a given script; a draft from a brief may have them merged.
 */
export function withLinesPerBeat(spec: StoryboardSpec): StoryboardSpec {
  if (spec.scenes.every(({ snapshots }) => snapshots.every(({ say }) => say.length < 2))) return spec;
  const { pictures } = castSpec(spec);
  const all = pictures.flat();
  // How many lines from the first one are one.
  const joinedIn = (picture: CastPicture): number => (shownAlone(picture, all[all.indexOf(picture) - 1]) !== undefined ? picture.snapshot.say.length : landsOnItem(picture) ? 2 : 1);
  if (all.every((picture) => joinedIn(picture) < 2)) return spec;
  return changeEach(spec, (snapshot, scene, index) => {
    const picture = pictures[scene]?.[index];
    const count = picture ? joinedIn(picture) : 1;
    return count < 2 ? snapshot : { ...snapshot, say: [snapshot.say.slice(0, count).join('\n'), ...snapshot.say.slice(count)] };
  });
}

const whyOf = ({ snapshot }: CastPicture): string => `via ${viaName(snapshot.via)}${snapshot.name ? ` (${snapshot.name})` : ''}`;

/** What appears in it, without the caption or status it gets. */
const newSubItems = ({ newChildren, holdIds }: CastBodyItem): string[] => newChildren.filter((id) => holdIds.includes(id));

/** A later key snapshot puts more in one of its boxes. */
function bringsMoreLater(picture: CastPicture, { pictures }: Cast): boolean {
  const all = pictures.flat();
  const boxes = new Set(picture.items.map(({ id }) => id));
  return all.slice(all.indexOf(picture) + 1).some(({ items }) => items.some((item) => boxes.has(item.id) && newSubItems(item).length > 0));
}

/** A box that stays gains or loses sub-items here, so those that stay may have to cross. */
const changesABox = ({ items, leaving }: CastPicture): boolean =>
  items.some((item) => !item.isNew && (newSubItems(item).length > 0 || (leaving[item.id]?.length ?? 0) > 0));

/** The zoom made the title large: it gets the size of any other. And an icon with its label that becomes the title alone gets it at once, as later pictures keep it. */
function isSizedAnew({ camera, title, main, items }: CastPicture): boolean {
  const isZoomed = camera?.move === 'zoom' && title.some(({ id }) => id === camera.into);
  return isZoomed || (items.length === 0 && main === undefined && title.length > 0 && title.every(({ isNew, form, drawn }) => (isNew || form !== undefined) && drawn.startsWith('bare')));
}

/** A layout key snapshot as the `place` step that shows it. `isSnug`: its boxes have no room yet for what comes later. */
function placeStep(picture: CastPicture, isSnug: boolean): PlaceStep & { why: string } {
  const { snapshot, title, items } = picture;
  const { told, quiet } = picture.marks;
  const inside = Object.fromEntries(
    [...(picture.main ? [picture.main] : []), ...items].flatMap(({ id }) => {
      const children = [...(quiet[id] ?? []), ...(items.find((item) => item.id === id)?.newChildren ?? told[id]?.map((mark) => mark.id) ?? [])];
      return children.length > 0 ? [[id, children] as const] : [];
    }),
  );
  const silent = Object.values(quiet).flat();
  const said = landingLines(picture);
  const as = formsOf(picture, (mention) => mention.form);
  const body = items.length > 0 ? bodyOf(picture) : undefined;
  const asList = items.filter((item) => item.isListLine).map(({ id }) => id);
  const asText = items.filter((item) => item.isLoneLabel).map(({ id }) => id);
  return {
    picture: {
      ...(title.length > 0 ? { title: { items: title.map(({ id }) => id), ...(snapshot.titleLayout ? { layout: snapshot.titleLayout } : {}), ...biggerOf(snapshot, title) } } : {}),
      ...(body ? { body: { ...body, ...(Object.keys(inside).length > 0 ? { inside } : {}) } } : {}),
      ...(Object.keys(as).length > 0 ? { as } : {}),
      ...(Object.keys(picture.leaving).length > 0 ? { leaving: picture.leaving } : {}),
      ...(isSnug ? { room: 'picture' as const } : {}),
      ...(Object.keys(picture.shapes).length > 0 ? { shapes: picture.shapes } : {}),
      ...(isSizedAnew(picture) ? { titleSize: 'new' as const } : {}),
      ...(asList.length > 0 ? { asList } : {}),
      ...(asText.length > 0 ? { asText } : {}),
      ...(picture.dimmed.length > 0 ? { dimmed: picture.dimmed } : {}),
      ...(silent.length > 0 ? { quiet: silent } : {}),
    },
    ...othersOf(picture),
    reveal: snapshot.reveal === 'together' || isToldInOne(picture, said.lines) ? 'together' : 'one-by-one',
    ...said,
    ...(picture.camera ? { pace: 'quick' as const } : picture.from < 0 ? {} : { pace: 'steady' as const }),
    ...(snapshot.reveal === 'typing' ? { typing: true } : {}),
    ...(snapshot.look === 'stat' || snapshot.mainLook === 'stat' ? { counting: true } : {}),
    why: `layout ${layoutOf(snapshot) ?? 'title'}${snapshot.name ? ` (${snapshot.name})` : ''}`,
  };
}

/** One line for all captions or statuses that items on screen get, and what else is new. */
const isToldInOne = ({ marks, units }: CastPicture, lines: readonly string[]): boolean => lines.length === 1 && units.length > 1 && Object.keys(marks.told).length > 0;

/** What happens to the rest. When all of it is pinned, keeping the pinned elements is keeping all. */
function othersOf({ snapshot, pinned, hasUnpinned }: CastPicture): Pick<PlaceStep, 'others' | 'stay'> {
  if (snapshot.others === 'dim') return { others: 'dim', ...(pinned?.length ? { stay: pinned } : {}) };
  if (pinned === undefined || (!hasUnpinned && snapshot.via === undefined)) return { others: snapshot.others ?? 'leave' };
  return { others: 'leave', ...(pinned.length > 0 ? { stay: pinned } : {}) };
}

function formsOf({ title, main, headers, items }: CastPicture, formOf: (mention: CastMention) => PlaceForm | undefined): Record<string, PlaceForm> {
  return Object.fromEntries(
    [...title, ...(main ? [main] : []), ...headers, ...items].flatMap((mention) => {
      const form = formOf(mention);
      return form ? [[mention.id, form] as const] : [];
    }),
  );
}

/** The element of `bigger`, when it is one of these. */
function biggerOf({ bigger }: Pick<SpecKeySnapshot, 'bigger'>, mentions: readonly CastMention[]): { bigger?: string } {
  const found = bigger === undefined ? undefined : mentions.find(({ item }) => item.label.toLowerCase() === bigger.toLowerCase());
  return found ? { bigger: found.id } : {};
}

function bodyOf({ snapshot, main, headers, items }: CastPicture): PlaceBody {
  const layout = layoutOf(snapshot) ?? 'row';
  const ids = items.map(({ id }) => id);
  const entry = layoutEntry(snapshot);
  return {
    layout,
    ...listOf(snapshot, layout, ids),
    ...(main ? { main: main.id } : {}),
    ...(headers.length > 0 ? { headers: headers.map(({ id }) => id) } : {}),
    ...(snapshot.direction && entry?.reads.includes('direction') ? { direction: snapshot.direction } : {}),
    ...(layout === 'compare' ? { divider: DIVIDER_ID } : {}),
    ...(snapshot.widths ? { widths: snapshot.widths } : {}),
    ...(snapshot.heights ? { heights: snapshot.heights } : {}),
    ...(snapshot.gridColumns && !snapshot.at ? { gridColumns: snapshot.gridColumns } : {}),
    ...(snapshot.at ? { at: cellsOf(snapshot, ids) } : {}),
    ...(entry?.reads.includes('lines') && snapshot.lines !== undefined ? { connect: snapshot.lines } : {}),
    ...biggerOf(snapshot, [...(main ? [main] : []), ...items]),
    size: snapshot.size ?? entry?.defaults.size ?? 'normal',
  };
}

/** The ids in the list the layout reads: one per column, one per row, or a single one. The middle of `sides` stands between its two columns in the order of the body, and is their `main`. */
function listOf(snapshot: SpecKeySnapshot, layout: PlaceBody['layout'], ids: readonly string[]): Pick<PlaceBody, 'items' | 'columns' | 'rows' | 'main'> {
  if (layout === 'sides') {
    const [inputs = [], [middle] = [], outputs = []] = grouped(bodyLists(snapshot), ids);
    return { columns: [inputs, outputs], ...(middle === undefined ? {} : { main: middle }) };
  }
  if (layout === 'columns' || layout === 'compare') return { columns: grouped(snapshot.columns ?? [snapshot.items], ids) };
  return snapshot.rows ? { rows: grouped(snapshot.rows, ids) } : { items: [...ids] };
}

/** The ids, split like the lists they come from. */
function grouped(lists: ReadonlyArray<readonly unknown[]>, ids: readonly string[]): string[][] {
  return lists.map((list, index) => {
    const start = lists.slice(0, index).reduce((sum, each) => sum + each.length, 0);
    return ids.slice(start, start + list.length);
  });
}

function cellsOf(snapshot: SpecKeySnapshot, ids: readonly string[]): Record<string, GridCell> {
  const labels = bodyItems(snapshot).map((item) => item.label.toLowerCase());
  return Object.fromEntries((snapshot.at ?? []).map(({ label, cell }) => [ids[labels.indexOf(label.toLowerCase())] ?? label, cell]));
}

/** Compiles the script and checks one key snapshot per key snapshot of the spec. */
function compiled(spec: StoryboardSpec, script: StoryScript, cast: Cast, origins: readonly CastPicture[][]): SpecCompileResult {
  const result = tryCompile(script);
  if ('issues' in result) {
    const broken = result.issues.map((issue) => ({ issue, picture: pictureAt(issue, origins) }));
    const known = new Set(broken.map(({ picture }) => picture));
    const others = cast.pictures.flat().filter((picture) => !known.has(picture) && !picture.camera?.isPlain);
    const alone = others.flatMap((picture) => aloneIssues(picture, script, cast).map((issue) => ({ issue, picture })));
    const told = [...broken, ...alone];
    // A highlight repeats the picture before it, and its faults with it.
    const isRepeated = ({ issue, picture }: (typeof told)[number]): boolean => picture?.written !== undefined && told.some((each) => each.picture === cast.pictures.flat()[picture.from] && withoutStep(each.issue) === withoutStep(issue));
    const all = told.filter((each) => !isRepeated(each)).sort((a, b) => order(a.picture, cast) - order(b.picture, cast));
    return failed(all.map(({ issue, picture }) => specMessage(issue, cast, picture)), script);
  }
  const issues = storylineOutline(result.project).scenes.flatMap((scene, index) => {
    const keys = keySnapshotGroups(scene).length;
    const wanted = spec.scenes[index]?.snapshots.length ?? 0;
    return keys === wanted ? [] : [`scene ${index + 1}: compiled to ${keys} key snapshots instead of ${wanted}`];
  });
  return issues.length > 0 ? failed(issues, script) : { ok: true, script, project: result.project, issues: [] };
}

const order = (picture: CastPicture | undefined, cast: Cast): number => (picture ? cast.pictures.flat().indexOf(picture) : -1);

function tryCompile(script: StoryScript): { project: Project } | { issues: string[] } {
  try {
    return { project: compileScript(script) };
  } catch (error) {
    if (error instanceof ScriptError) return { issues: error.issues };
    // A layout bug must not take the whole request down: report it like any other issue.
    const message = error instanceof Error ? (error.message.split('\n')[0] ?? error.message) : String(error);
    return { issues: [`the storyboard could not be laid out (${message})`] };
  }
}

/** What is wrong with a picture by itself: the script stops at its first problem, so the pictures after it are tried alone. */
function aloneIssues(picture: CastPicture, script: StoryScript, { pictures }: Cast): string[] {
  const { picture: { leaving: _leaving, quiet: _quiet, ...shown }, stay: _stay, pace: _pace, opening: _opening, ...step } = placeStep(picture, false);
  const all = pictures.flat();
  const held = new Set([...picture.title, ...(picture.main ? [picture.main] : []), ...picture.headers, ...picture.items].map(({ id }) => id).concat(picture.items.flatMap(({ holdIds }) => holdIds)));
  // Only the sub-items of this picture, and those that stand by themselves in it: its boxes have no room for others.
  const absent = new Set(all.flatMap(({ items }) => items.flatMap(newSubItems)).filter((id) => !held.has(id)));
  const elements = withoutMarks(script.elements, new Set([...absent, ...picture.marks.waiting]));
  const changes = [...comesFrom(picture, all), picture].flatMap(({ shapes }) => Object.entries(shapes));
  const shapes: Record<string, PlaceShape> = Object.fromEntries(changes.filter(([id]) => elements.some((element) => element.id === id)));
  const { inside: _inside, ...body } = shown.body ?? {};
  const alone: VerbStep = {
    ...step,
    verb: 'place',
    picture: { ...shown, ...(shown.body ? { body: body as PlaceBody } : {}), as: formsOf(picture, (mention) => mention.shows), shapes },
    others: 'leave',
    reveal: 'together',
    lines: [picture.label],
  };
  const result = tryCompile({ ...script, elements, scenes: [{ title: picture.label, steps: [alone] }] });
  return 'issues' in result ? result.issues : [];
}

/** The pictures this one grew out of, the first one first. What a zoom changed is undone by the way back. */
function comesFrom({ from }: CastPicture, all: readonly CastPicture[]): CastPicture[] {
  const before = all[from];
  return before ? [...comesFrom(before, all), before] : [];
}

const STEP_ISSUE = /^scenes\.(\d+)\.steps\.(\d+) \([a-z]+\): ([\s\S]*)$/;

function pictureAt(issue: string, origins: readonly CastPicture[][]): CastPicture | undefined {
  const match = STEP_ISSUE.exec(issue);
  return match ? origins[Number(match[1])]?.[Number(match[2])] : undefined;
}

const withoutStep = (issue: string): string => STEP_ISSUE.exec(issue)?.[3] ?? issue;

/** A highlight draws the picture before it, so only `bigger` can be changed in it. */
function changeThere({ written, from }: CastPicture, { pictures }: Cast): string {
  const all = pictures.flat();
  let repeated = all[from];
  while (repeated?.written) repeated = all[repeated.from];
  return written ? `. This highlight repeats ${repeated?.label}: change it there${written.bigger === undefined ? '' : ', or leave "bigger" out here'}` : '';
}

/** An issue of the engine in the words of the spec: the key snapshot instead of the step, labels instead of ids. */
function specMessage(issue: string, cast: Cast, picture: CastPicture | undefined): string {
  const text = withoutStep(issue).replace(/^"(?:place|zoom|travel|back|explain|decompose)":?\s*/, '');
  const named = text.replace(/"([^"]+)"/g, (whole, id: string) => (cast.labelOf.has(id) ? `"${cast.labelOf.get(id)}"` : whole));
  return picture ? `${originOf(picture)}: ${named}${changeThere(picture, cast)}` : named;
}
