import type { Staging } from '@visual-flow/story-core';
import { z } from 'zod';
import { plural, updateScene } from '@/components/create/scene-list';
import { SCENE_LIMITS, type StoryboardScene } from '@/lib/storyboard-doc';
import { newSceneId, oneLine } from '@/lib/storyboard-scenes';
import { ToolError } from './tool';

/** Fields of a scene, and the scene list with changes. Pure: every function returns a new array. */

/** A layout of one scene. Without `share`: every scene has the room of the story. */
export const sceneLayoutSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('content') }),
  z.strictObject({ kind: z.literal('speaker') }),
  z.strictObject({ kind: z.literal('beside'), side: z.enum(['left', 'right']) }),
  z.strictObject({ kind: z.literal('stacked'), speaker: z.enum(['top', 'bottom']) }),
  z.strictObject({ kind: z.literal('over'), corner: z.enum(['bottom-left', 'bottom-right']) }),
]) satisfies z.ZodType<Staging>;

export const sceneFieldsSchema = z.strictObject({
  title: z.string().max(SCENE_LIMITS.title).optional().describe('Title of the scene'),
  shows: z.string().max(SCENE_LIMITS.shows).optional().describe('What the scene shows, never spoken'),
  speech: z.string().max(SCENE_LIMITS.speech).optional().describe('The exact spoken words'),
  layout: sceneLayoutSchema.optional().describe('Only for a scene that differs from the story'),
});

/** The scenes of a new storyboard; none is fine. */
export const scenesSchema = z.array(sceneFieldsSchema).max(SCENE_LIMITS.scenes);
export const newScenesSchema = scenesSchema.min(1);

export type SceneFields = z.output<typeof sceneFieldsSchema>;

export interface SceneChange {
  title?: string;
  shows?: string;
  speech?: string;
  /** null takes the own layout away: as the story. */
  layout?: Staging | null;
  /** Where the scene stands after the move, from 1. */
  position?: number;
}

/** New scenes with ids that are not in `taken`; a text that is left out is empty. */
export function scenesOf(fields: readonly SceneFields[], taken: ReadonlySet<string>): StoryboardScene[] {
  const ids = new Set(taken);
  return fields.map(({ title = '', shows = '', speech = '', layout }) => {
    const id = newSceneId(ids);
    ids.add(id);
    return { id, title: oneLine(title), shows, speech, ...(layout === undefined ? {} : { staging: layout }) };
  });
}

const positionError = (scenes: number, last: number): ToolError => new ToolError(`The script has ${plural(scenes, 'scene')}: position can be 1 to ${last}.`);

/** `position`: where the first new scene stands, from 1; left out: at the end. */
export function insertScenes(scenes: readonly StoryboardScene[], added: readonly StoryboardScene[], position?: number): StoryboardScene[] {
  if (scenes.length + added.length > SCENE_LIMITS.scenes) {
    throw new ToolError(
      `The script has ${plural(scenes.length, 'scene')} and holds at most ${SCENE_LIMITS.scenes}: ${SCENE_LIMITS.scenes - scenes.length} more fit, ${added.length} were given.`,
    );
  }
  const end = scenes.length + 1;
  const at = position ?? end;
  if (at > end) throw positionError(scenes.length, end);
  return [...scenes.slice(0, at - 1), ...added, ...scenes.slice(at - 1)];
}

export function changeScene(scenes: readonly StoryboardScene[], sceneId: string, { title, shows, speech, layout, position }: SceneChange): StoryboardScene[] {
  if (!scenes.some((scene) => scene.id === sceneId)) throw new ToolError(`No scene "${sceneId}" in the script. Call get_storyboard for the ids.`);
  if (position !== undefined && position > scenes.length) throw positionError(scenes.length, scenes.length);
  const changed = updateScene(scenes, sceneId, {
    ...(title === undefined ? {} : { title: oneLine(title) }),
    ...(shows === undefined ? {} : { shows }),
    ...(speech === undefined ? {} : { speech }),
    ...(layout === undefined ? {} : { staging: layout ?? undefined }),
  });
  if (position === undefined) return changed;
  const others = changed.filter((scene) => scene.id !== sceneId);
  return [...others.slice(0, position - 1), ...changed.filter((scene) => scene.id === sceneId), ...others.slice(position - 1)];
}

/** All or nothing: one unknown id and no scene goes. */
export function removeScenes(scenes: readonly StoryboardScene[], sceneIds: readonly string[]): StoryboardScene[] {
  const known = new Set(scenes.map((scene) => scene.id));
  const unknown = sceneIds.filter((id) => !known.has(id));
  if (unknown.length > 0) throw new ToolError(`Not in the script: ${unknown.join(', ')}. Nothing was deleted.`);
  return scenes.filter((scene) => !sceneIds.includes(scene.id));
}
