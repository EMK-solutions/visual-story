/**
 * Scenes the author describes in the script itself, beside the words that are spoken. A line
 * `# Title` starts a scene; lines `> …` under it say what the author expects to see in it. Neither
 * is spoken: the voice, the segments and their times see only the other lines.
 *
 *   # Last month on the board
 *   > A Kanban board: Planned, In progress, Done. The portal tile opens into its four parts.
 *   Here is our team's board for the November planning.
 */
import { LINE_BREAK } from '../speech';

const LINES = /\r\n|[\r\n\u2028\u2029]/;
const SCENE_HEADING = /^[ \t]*#[ \t]+(\S.*)$/;
const SCENE_NOTE = /^[ \t]*>(?:[ \t]+(.*))?$/;

/** A scene of the author's: its title, what it should show, and the segments it speaks (1-based, inclusive). */
export interface SceneNote {
  title: string;
  description: string;
  first: number;
  last: number;
}

export interface ScenePlan {
  /** The script without its scene lines: what is spoken. */
  spoken: string;
  /** The spoken segments, in order, cut by the splitter given. */
  segments: string[];
  /** Empty when the script describes no scene. */
  scenes: SceneNote[];
  /** Scenes that cannot be used, said to the author. */
  problems: string[];
}

/** A line that is never spoken: a scene heading or a line describing a scene. */
export const isSceneLine = (line: string): boolean => SCENE_HEADING.test(line) || SCENE_NOTE.test(line);

/** The script with every scene line blanked: the same length and line breaks, so places in it stay where they are. */
export function maskSceneLines(text: string): string {
  if (!/[#>]/.test(text)) return text;
  return text
    .split(/(\r\n|[\r\n\u2028\u2029])/)
    .map((part) => (LINE_BREAK.test(part) || !isSceneLine(part) ? part : ' '.repeat(part.length)))
    .join('');
}

/** The script as it is read aloud: without its scene lines. */
export const spokenScript = (text: string): string =>
  text
    .split(LINES)
    .filter((line) => !isSceneLine(line))
    .join('\n');

/** One part of a script cut at its headings. */
export interface SceneBlock {
  title: string;
  notes: string[];
  lines: string[];
}

/**
 * The script cut at its `# ` headings: block 0 (title '') holds what comes before the first heading, then one
 * block per heading. `notes`: the text of each `>` line, trimmed ('' for a bare `>`); `lines`: the other lines as written.
 */
export function sceneBlocks(text: string): SceneBlock[] {
  const blocks: SceneBlock[] = [{ title: '', notes: [], lines: [] }];
  for (const line of text.split(LINES)) {
    const heading = SCENE_HEADING.exec(line);
    const note = heading ? null : SCENE_NOTE.exec(line);
    const block = blocks[blocks.length - 1] as SceneBlock;
    if (heading) blocks.push({ title: (heading[1] ?? '').trim(), notes: [], lines: [] });
    else if (note) block.notes.push((note[1] ?? '').trim());
    else block.lines.push(line);
  }
  return blocks;
}

/**
 * The author's scenes and the segments each speaks. `split` cuts spoken words into segments; a scene
 * line always starts a line of its own, so cutting scene by scene gives the same segments as cutting
 * the whole script. Words before the first heading belong to the first scene.
 */
export function scenePlan(text: string, split: (spoken: string) => readonly string[]): ScenePlan {
  const blocks = sceneBlocks(text);
  const spoken = blocks.flatMap((block) => block.lines).join('\n');
  const pieces = blocks.map((block) => [...split(block.lines.join('\n'))]);
  const segments = pieces.flat();
  const lead = blocks[0] as SceneBlock;
  const isPlanned = blocks.length > 1 || lead.notes.length > 0;
  if (!isPlanned) return { spoken, segments, scenes: [], problems: [] };
  // Words before the first heading open the first scene.
  const [leadPieces, ...rest] = pieces;
  const described = lead.notes.length > 0 ? blocks : blocks.slice(1);
  const counts = lead.notes.length > 0 ? pieces.map((piece) => piece.length) : rest.map((piece, index) => piece.length + (index === 0 ? (leadPieces?.length ?? 0) : 0));
  const scenes: SceneNote[] = [];
  const problems: string[] = [];
  let next = 1;
  described.forEach((block, index) => {
    const count = counts[index] ?? 0;
    const title = block.title || `Scene ${index + 1}`;
    if (count === 0) {
      problems.push(`The scene "${title}" has no words to speak: give it a line of the script, or join it with the scene before.`);
      return;
    }
    scenes.push({ title, description: block.notes.filter((note) => note !== '').join('\n'), first: next, last: next + count - 1 });
    next += count;
  });
  return { spoken, segments, scenes, problems };
}

/** The author's scenes for a model: one line each, with the segments it speaks, then what it should show. */
export function sceneRequest(scenes: readonly SceneNote[], name: (number: number) => string = String): string {
  if (scenes.length === 0) return '';
  const rows = scenes.map((scene, index) => {
    const span = scene.first === scene.last ? `segment ${name(scene.first)}` : `segments ${name(scene.first)} to ${name(scene.last)}`;
    return `${index + 1}. "${scene.title}" speaks ${span}.${scene.description ? ` ${scene.description.replace(/\n+/g, ' ')}` : ''}`;
  });
  return [
    `The author divided the script into ${scenes.length} scene${scenes.length === 1 ? '' : 's'}. Make exactly these scenes, in this order, each speaking its segments. What a scene's description says is what the author expects to see in it; how it is drawn, placed and moved is yours, and so is anything it leaves open.`,
    ...rows,
  ].join('\n');
}
