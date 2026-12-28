import { parseAnswer, sceneRunOf, tornScenes, type FontId, type Project, type RunScene } from '@visual-flow/story-core';
import { versionKind } from '@/lib/version-kind';
import { matchScenes, scenesOfVersion } from '@/lib/version-scenes';
import type { VersionScene } from '@/lib/version-record';
import { layoutOfVersion, type StoryShape } from '@/lib/story-format';
import type { StoryboardDoc, StoryboardVersion } from '@/lib/storyboard-doc';
import { draftSide } from './draft-side';
import type { StoryboardRun } from './storyboard-run';
import { baseInput, baseSide, segmentsOf } from './storyboard-update';
import { readVersion, type EditionView } from './storyboards';

/**
 * The same content for another screen (ADR-025): a variant that adapts another one sends the key frames of that one
 * along with the script, cut to the scenes a run makes, with the request to lay them out anew. They are a reference in
 * the first request, never the base of the run: nothing of them is held fixed, and every new picture is checked for
 * its own shape. A variant with new visuals has no source, so nothing of another variant can reach its requests.
 */

export interface AdaptSource {
  /** The name of the variant. */
  name: string;
  version: StoryboardVersion;
  answer: string | null;
  project: Project | null;
}

/** A scene a run makes, by its segments in the run. */
export type MadeScene = Pick<VersionScene, 'sceneId' | 'title' | 'first' | 'last'>;

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** The key frames that the open variant adapts, as they are now; null: it adapts none, or the other variant has none any more. */
export async function adaptSourceOf({ doc, editionId, editions }: EditionView): Promise<AdaptSource | null> {
  const from = editions.find(({ id }) => id === editionId)?.adaptedFrom;
  const source = editions.find(({ id }) => id === from);
  if (source === undefined || source.keyFramesId === null) return null;
  const read = await readVersion(doc.id, source.keyFramesId);
  return read === null ? null : { name: source.name, version: read.version, answer: read.answer, project: read.project };
}

interface Pair {
  made: MadeScene;
  source: VersionScene;
  hasSameWords: boolean;
}

/** The scenes of the run that have key frames in the source, in the order of the run. */
function pairsOf(doc: Pick<StoryboardDoc, 'scenes'>, run: Pick<StoryboardRun, 'segments'>, made: readonly MadeScene[], { version }: AdaptSource, project: Project): Pair[] {
  const { segments } = version.input.script;
  const { bySceneId } = matchScenes(doc.scenes, scenesOfVersion(version, project) ?? [], segments);
  return made.flatMap((scene): Pair[] => {
    const source = scene.sceneId === null ? undefined : bySceneId.get(scene.sceneId);
    if (source === undefined) return [];
    const [now, then] = [run.segments.slice(scene.first - 1, scene.last), segments.slice(source.first - 1, source.last)];
    return [{ made: scene, source, hasSameWords: now.length === then.length && now.every((text, index) => text === then[index]) }];
  });
}

/** The source as its kind assembles it; null when it can no longer be read. */
function sideOf({ version, answer, project }: AdaptSource, font: FontId) {
  const input = baseInput(version, font);
  if (versionKind(version) === 'storyboard') return baseSide(input, answer);
  return project === null ? null : draftSide(answer, segmentsOf(input), project, { font, ...(input.layout === undefined ? {} : { layout: input.layout }) });
}

/** A beat without the segments it speaks: they would name other words than those of the run. */
const withoutWords = (beat: unknown): unknown => (isRecord(beat) ? Object.fromEntries(Object.entries(beat).filter(([field]) => field !== 'speechSegmentId' && field !== 'moreSegmentIds')) : beat);

/** The answer as a reference: without moves, and without segments in scenes whose words are not those of the run. */
function asReference(answer: Json, pairs: readonly Pair[]): Json {
  const { transitions: _transitions, ...rest } = answer;
  const isSpoken = (id: unknown): boolean => pairs.some(({ source, hasSameWords }) => hasSameWords && source.answerSceneId === id);
  return { ...rest, scenes: listOf(answer.scenes).map((scene) => (isRecord(scene) && !isSpoken(scene.id) ? { ...scene, beats: listOf(scene.beats).map(withoutWords) } : scene)) };
}

/** The source cut to the scenes of the run, with the segment ids of the run. A draft whose scenes share pictures is sent whole, without segments. */
function cutTo(pairs: readonly Pair[], source: AdaptSource, side: NonNullable<ReturnType<typeof sideOf>>): Json | null {
  const answer = parseAnswer(side.answerText);
  if (!isRecord(answer)) return null;
  const isDraft = versionKind(source.version) === 'animated';
  const scenes = pairs.map(({ made, source: { answerSceneId } }): RunScene => ({ kind: 'keep', sceneId: answerSceneId, first: made.first }));
  if (isDraft && tornScenes(answer, scenes).length > 0) return asReference(answer, []);
  const cut = sceneRunOf({ side, answer }, scenes, [], { isDraft }).answer;
  return isRecord(cut) ? asReference(cut, pairs) : null;
}

const SCREENS: Readonly<Record<StoryShape, string>> = { '16:9': 'wide (16:9), for a computer', '9:16': 'tall (9:16), for a phone' };

/** One line per scene: which scene of the reference it is, and whether its words are the same. */
const sceneLine = ({ made, source, hasSameWords }: Pair): string =>
  `- "${made.title}" (segments s${made.first} to s${made.last}) is the scene "${source.answerSceneId}" there. ${hasSameWords ? 'Its words are the same.' : 'Its words have changed since: tell the words above, and take from there what still fits them.'}`;

/** The rules of an adaptation. `isNew`: the shape is another one. */
function rules(isNew: boolean): string[] {
  return [
    'This is the same story for another screen, not a new idea. Keep:',
    '- for each key frame there one key frame here, in the same order and over the same segments;',
    '- what is seen in it: the same things, drawn in the same way, with the same icons, tones, texts and numbers, and the same one thing that leads;',
    '- the key visuals, and which things stay from one key frame to the next. You may use the same ids for the same things, as long as your own storyboard has not given them to something else.',
    ...(isNew
      ? [
          'Lay every key frame out anew for the frame of this story. Do not scale the old positions or squeeze the old areas in: choose the areas, panels, positions and sizes that this shape needs. What stood side by side mostly stands one below the other here, or the other way round.',
          'When a key frame holds more than fits well in this shape, shorten its texts, or show it as two key frames.',
        ]
      : []),
    'The style, the colours and the layouts asked for above win over what this JSON shows. It is only there to read: never answer with changes to it.',
  ];
}

export type AdaptedStory = { ok: true; text: string | null } | { ok: false; error: string };

/** What the request says of the source; `text` null: none of the scenes has key frames there. Pure. */
export function adaptedStoryText(doc: Pick<StoryboardDoc, 'scenes'>, run: Pick<StoryboardRun, 'segments' | 'font' | 'layout'>, made: readonly MadeScene[], source: AdaptSource): AdaptedStory {
  const side = sideOf(source, run.font);
  const pairs = side === null ? [] : pairsOf(doc, run, made, source, side.project);
  if (side !== null && pairs.length === 0) return { ok: true, text: null };
  const reference = side === null ? null : cutTo(pairs, source, side);
  if (reference === null) return { ok: false, error: `The key frames of "${source.name}" can no longer be read, so they cannot be adapted.` };
  const [from, to] = [layoutOfVersion(source.version).shape, run.layout?.shape ?? '16:9'];
  const lead = `## The key frames to adapt\n\nThese scenes have key frames already, in a story that is ${SCREENS[from]}. This story is ${SCREENS[to]}.`;
  return { ok: true, text: [`${lead}\n${pairs.map(sceneLine).join('\n')}`, JSON.stringify(reference), rules(from !== to).join('\n')].join('\n\n') };
}

/** The run with the key frames it adapts; the same run without a source. */
export function withAdaptedStory<Run extends StoryboardRun>(doc: Pick<StoryboardDoc, 'scenes'>, run: Run, made: readonly MadeScene[], source: AdaptSource | null): { ok: true; run: Run } | { ok: false; error: string } {
  if (source === null) return { ok: true, run };
  const adapted = adaptedStoryText(doc, run, made, source);
  if (!adapted.ok) return adapted;
  return { ok: true, run: adapted.text === null ? run : { ...run, adapted: adapted.text } };
}

/** The scenes of a run of a document. */
export const madeIn = ({ scenes, sceneIds = [] }: Pick<StoryboardRun, 'scenes' | 'sceneIds'>): MadeScene[] => scenes.map(({ title, first, last }, index) => ({ sceneId: sceneIds[index] ?? null, title, first, last }));
