import { estimateSpeechSeconds, isSceneLine, sceneBlocks, scenePlan, splitSegments, type ScenePlan } from '@visual-flow/story-core';
import { MAX_SCRIPT_WORDS } from '@/lib/narration';
import { SCENE_ID, type StoryboardScene } from '@/lib/storyboard-doc';

/**
 * The scene list of a storyboard as the script text of today's format (`# title`, `> what it shows`, the
 * speech) and back, so the plan and the cards never disagree. Client-safe.
 */

const ID_DIGITS = 8;
const MAX_ID_TRIES = 50;

const defaultRandom = (): string => globalThis.crypto.randomUUID();
/** White space, line breaks too, as one space; trimmed. */
export const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** Trimmed lines without the blank ones, joined with '\n': what `scenesToScript` keeps of a description. */
export const sceneShows = (shows: string): string =>
  shows
    .split(/\r\n|[\r\n\u2028\u2029]/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join('\n');

/** `scene-` + 8 hex characters from `random()`, tried again while taken. */
export function newSceneId(taken: ReadonlySet<string>, random: () => string = defaultRandom): string {
  for (let attempt = 0; attempt < MAX_ID_TRIES; attempt += 1) {
    const id = `scene-${random().replace(/-/g, '').slice(0, ID_DIGITS)}`;
    if (!taken.has(id) && SCENE_ID.test(id)) return id;
  }
  throw new Error('No free scene id');
}

/**
 * The script text: per scene `# <title>`, a `> <line>` per non-blank line of `shows`, then the speech; scenes apart by
 * one blank line; '\n' at the end; '' for no scenes. A blank title is written `Scene <n>`; white space in a title
 * (line breaks too) becomes one space.
 */
export function scenesToScript(scenes: readonly StoryboardScene[]): string {
  if (scenes.length === 0) return '';
  const blocks = scenes.map((scene, index) => {
    const lines = [`# ${oneLine(scene.title) || `Scene ${index + 1}`}`];
    const shows = sceneShows(scene.shows);
    if (shows !== '') lines.push(...shows.split('\n').map((line) => `> ${line}`));
    const speech = scene.speech.trim();
    if (speech !== '') lines.push(speech);
    return lines.join('\n');
  });
  return `${blocks.join('\n\n')}\n`;
}

/**
 * The scenes of a script in today's format, by `sceneBlocks` (same rules as `scenePlan`). Scene i keeps `keepIds[i]`
 * when given, else gets a new id.
 */
export function scenesFromScript(
  text: string,
  keepIds: readonly string[] = [],
  newId: (taken: ReadonlySet<string>) => string = (taken) => newSceneId(taken),
): StoryboardScene[] {
  const [lead, ...headed] = sceneBlocks(text);
  if (lead === undefined) return [];
  const leadSpeech = lead.lines.join('\n').trim();
  let parts: { title: string; notes: string[]; speech: string }[];
  if (headed.length === 0 && lead.notes.length === 0) {
    parts = leadSpeech === '' ? [] : [{ title: '', notes: [], speech: leadSpeech }];
  } else if (lead.notes.length > 0) {
    parts = [{ title: '', notes: lead.notes, speech: leadSpeech }, ...headed.map((block) => ({ title: block.title, notes: block.notes, speech: block.lines.join('\n').trim() }))];
  } else {
    parts = headed.map((block, index) => {
      const own = block.lines.join('\n').trim();
      return { title: block.title, notes: block.notes, speech: index === 0 ? [leadSpeech, own].filter((piece) => piece !== '').join('\n') : own };
    });
  }
  const taken = new Set(keepIds.slice(0, parts.length));
  return parts.map((part, index) => {
    const kept = keepIds[index];
    const id = kept ?? newId(taken);
    taken.add(id);
    return { id, title: part.title || `Scene ${index + 1}`, shows: part.notes.filter((note) => note !== '').join('\n'), speech: part.speech };
  });
}

/** The first line that is spoken, trimmed; '' for a scene without words: lines that start with # or > are none. */
export const firstSpokenLine = ({ speech }: Pick<StoryboardScene, 'speech'>): string =>
  speech
    .split(/\r\n|[\r\n\u2028\u2029]/)
    .map((line) => line.trim())
    .find((line) => line !== '' && !isSceneLine(line)) ?? '';

/** Words, seconds and the speech segments as the engine cuts them. */
export function sceneStats(scene: StoryboardScene): { words: number; seconds: number; segments: string[] } {
  return {
    words: scene.speech.match(/\S+/g)?.length ?? 0,
    seconds: estimateSpeechSeconds(scene.speech, { minSeconds: 0 }),
    segments: splitSegments(scene.speech).map(({ text }) => text),
  };
}

export function storyboardTotals(scenes: readonly StoryboardScene[]): { scenes: number; words: number; seconds: number; isOverVoiceLimit: boolean } {
  const stats = scenes.map(sceneStats);
  const words = stats.reduce((sum, item) => sum + item.words, 0);
  const seconds = Math.round(stats.reduce((sum, item) => sum + item.seconds, 0) * 100) / 100;
  return { scenes: scenes.length, words, seconds, isOverVoiceLimit: words > MAX_SCRIPT_WORDS };
}

/** What `storyboardPlan` would say about this scene's lines; [] for a scene without words (the page says *No words yet*). `position` from 0, for a blank title. */
export function sceneProblems(scene: StoryboardScene, position: number): string[] {
  if (scene.speech.trim() === '') return [];
  return storyboardPlan([{ ...scene, title: oneLine(scene.title) || `Scene ${position + 1}` }]).problems;
}

/** What a route needs: the plan of the script text, its problems plus one per speech line that would be read as a scene line. */
export function storyboardPlan(scenes: readonly StoryboardScene[]): ScenePlan {
  const plan = scenePlan(scenesToScript(scenes), (spoken) => splitSegments(spoken).map(({ text }) => text));
  const problems = [...plan.problems];
  scenes.forEach((scene, index) => {
    const title = oneLine(scene.title) || `Scene ${index + 1}`;
    for (const line of scene.speech.split(/\r\n|[\r\n\u2028\u2029]/)) {
      if (isSceneLine(line)) problems.push(`In the scene "${title}", the line "${line.trim()}" starts with # or > and would be read as a scene line; it is never spoken.`);
    }
  });
  return { ...plan, problems };
}
