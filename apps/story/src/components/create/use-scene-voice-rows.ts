'use client';

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { partsInUse, sceneVoiceState, type SceneVoiceState, type VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { sceneVoiceRows, type SceneVoiceRow } from '@/lib/voice-needs';

/** So long after the last change of a scene its own voice is compared with the new words. */
export const OWN_STATE_DELAY_MS = 400;

/** The state of an own voice, and what it was worked out from. */
interface KnownState {
  words: string;
  /** The parts in use, and which of their recordings have words. */
  sound: string;
  state: SceneVoiceState;
}

function soundOf({ voice, transcripts }: VoiceView, sceneId: string): string {
  const parts = partsInUse(voice, sceneId);
  return JSON.stringify(parts.map((part) => [part.recordingId, part.fromSeconds, part.toSeconds, Object.hasOwn(transcripts, part.recordingId)]));
}

interface Rows {
  rows: SceneVoiceRow[];
  /** Some state is that of earlier words. */
  isWaiting: boolean;
}

/** `isDue`: also compares the scenes of which only the words changed. */
function rowsWith(known: RefObject<ReadonlyMap<string, KnownState>>, scenes: readonly StoryboardScene[], view: VoiceView, isDue: boolean): Rows {
  const next = new Map<string, KnownState>();
  let isWaiting = false;
  const stateOf = ({ id }: StoryboardScene, lines: readonly string[]): SceneVoiceState => {
    const isOwn = Object.hasOwn(view.voice.scenes, id) && view.voice.scenes[id].use === 'own';
    if (!isOwn) return sceneVoiceState(view, id, lines);
    const words = JSON.stringify(lines);
    const sound = soundOf(view, id);
    const before = known.current.get(id);
    const isSameSound = before?.sound === sound;
    if (before !== undefined && isSameSound && (before.words === words || !isDue)) {
      isWaiting ||= before.words !== words;
      next.set(id, before);
      return before.state;
    }
    const state = sceneVoiceState(view, id, lines);
    next.set(id, { words, sound, state });
    return state;
  };
  const rows = sceneVoiceRows(scenes, view, stateOf);
  known.current = next;
  return { rows, isWaiting };
}

/**
 * `sceneVoiceRows`, without working out again what cannot have changed: comparing an own voice with its script takes too
 * long for every key. While the author types, a scene keeps the state of its earlier words. Undefined without a voice.
 */
export function useSceneVoiceRows(scenes: readonly StoryboardScene[], view: VoiceView | null): SceneVoiceRow[] | undefined {
  const known = useRef<ReadonlyMap<string, KnownState>>(new Map());
  /** The scenes that stayed unchanged for the delay. */
  const [dueScenes, setDueScenes] = useState<readonly StoryboardScene[] | null>(null);
  const isDue = dueScenes === scenes;
  const shown = useMemo(() => (view === null ? null : rowsWith(known, scenes, view, isDue)), [scenes, view, isDue]);
  const isWaiting = shown?.isWaiting ?? false;

  useEffect(() => {
    if (!isWaiting) return;
    const timer = setTimeout(() => setDueScenes(scenes), OWN_STATE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [scenes, isWaiting]);

  return shown?.rows;
}
