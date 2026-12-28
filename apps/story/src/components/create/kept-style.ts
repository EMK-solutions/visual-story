import { PACE_PRESETS, STYLE_PRESETS } from '@/lib/guide-presets';
import type { StoryboardSettings, StoryboardVersion } from '@/lib/storyboard-doc';
import { isPaceNew, isStyleNew } from '@/lib/version-look';
import type { CreateSceneRow } from './create-scenes';

/** The scenes a run would keep in a style or pace that is not the one of the Brief. Pure. */

export interface KeptStyle {
  /** The scene's number in the script. */
  number: number;
  /** 'the style Business', 'the pace Lively'. */
  words: string;
}

/** The version whose run made this scene: a run of other scenes and a new look keep it as it was. An update may have changed it, so the way back ends there. */
export function sceneMadeIn(versions: readonly StoryboardVersion[], version: StoryboardVersion, answerSceneId: string): StoryboardVersion {
  const before = versions.find(({ id }) => id === version.basedOn);
  const isTakenOver = version.mode === 'look' || version.kept?.scenes.includes(answerSceneId) === true;
  return before !== undefined && isTakenOver ? sceneMadeIn(versions, before, answerSceneId) : version;
}

function presetWords(name: 'style' | 'pace', { input }: StoryboardVersion): string {
  const param = input.guide?.params.find((one) => one.name === name);
  const presets: readonly { id: string; title: string }[] = name === 'style' ? STYLE_PRESETS : PACE_PRESETS;
  const title = presets.find(({ id }) => id === param?.preset)?.title;
  return title === undefined || param?.text !== undefined ? `another ${name}` : `the ${name} ${title}`;
}

/** `rows`: the scenes a run keeps. */
export function keptStyles(settings: Pick<StoryboardSettings, 'style' | 'pace'>, versions: readonly StoryboardVersion[], version: StoryboardVersion, rows: readonly CreateSceneRow[]): KeptStyle[] {
  return rows.flatMap(({ number, status }): KeptStyle[] => {
    const made = status?.made ?? null;
    if (made === null) return [];
    const from = sceneMadeIn(versions, version, made.answerSceneId);
    if (isStyleNew(settings, from)) return [{ number, words: presetWords('style', from) }];
    return isPaceNew(settings, from) ? [{ number, words: presetWords('pace', from) }] : [];
  });
}
