'use client';

import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { newSceneId } from '@/lib/storyboard-scenes';
import { addScene, duplicateScene, moveScene, openIndex, removeScene, sceneLabel, type ScenesUpdate } from './scene-list';
import type { ScriptPlace } from './use-script-place';

export interface SceneActions {
  /** On the step's root: the focus is looked for in it. */
  root: RefObject<HTMLDivElement | null>;
  /** Read out after a move. */
  announcement: string;
  add(): void;
  duplicate(index: number): void;
  remove(index: number): void;
  move(index: number, delta: -1 | 1): void;
  /** After an import: opens the first scene, focus on its title. */
  openFirst(): void;
  /** Opens a scene, focus on its title. */
  openAt(sceneId: string): void;
  /** The focus on the title of the open scene. */
  focusTitle(): void;
}

/** What gets the focus after the next render: the title of the open scene (without scenes, the way to the first one), or the element that had it. */
type FocusTarget = { kind: 'open-scene' } | { kind: 'element'; element: Element | null };

const nextId = (scenes: readonly StoryboardScene[]): string => newSceneId(new Set(scenes.map((scene) => scene.id)));
const hasWords = (scene: StoryboardScene): boolean => scene.shows.trim() !== '' || scene.speech.trim() !== '';

function useFocusAfterRender(root: RefObject<HTMLDivElement | null>): (next: FocusTarget) => void {
  const target = useRef<FocusTarget | null>(null);
  const [tick, setTick] = useState(0);
  useLayoutEffect(() => {
    const wanted = target.current;
    target.current = null;
    if (!wanted) return;
    if (wanted.kind === 'element' && wanted.element instanceof HTMLElement && wanted.element.isConnected) {
      // A button of the scene's menu that is now off: the menu keeps the focus itself.
      if (!wanted.element.matches(':disabled')) wanted.element.focus();
      return;
    }
    const find = (selector: string) => root.current?.querySelector<HTMLElement>(selector) ?? null;
    (find('[data-field="title"]') ?? find('[data-first-scene]'))?.focus();
  }, [root, tick]);
  return (next) => {
    target.current = next;
    setTick((count) => count + 1);
  };
}

/** Add, duplicate, delete and move scenes, with the scene that is open and the focus afterwards. `onDuplicated`: what is kept by scene id outside the script can be copied too. */
export function useSceneActions(scenes: StoryboardScene[], update: ScenesUpdate, place: ScriptPlace, onDuplicated?: (fromId: string, toId: string) => void): SceneActions {
  const root = useRef<HTMLDivElement>(null);
  const [announcement, setAnnouncement] = useState('');
  const focusAfterRender = useFocusAfterRender(root);
  const openId = scenes[openIndex(scenes, place.sceneId)]?.id ?? null;
  const open = (id: string | null) => {
    place.select(id);
    focusAfterRender({ kind: 'open-scene' });
  };

  return {
    root,
    announcement,
    add: () => {
      const id = nextId(scenes);
      update((current) => addScene(current, id));
      open(id);
    },
    duplicate: (index) => {
      const id = nextId(scenes);
      update((current) => duplicateScene(current, index, id));
      onDuplicated?.(scenes[index].id, id);
      open(id);
    },
    remove: (index) => {
      const scene = scenes[index];
      if (hasWords(scene) && !window.confirm(`Delete scene ${index + 1} "${sceneLabel(scene, index)}"? Its words go with it.`)) return;
      const neighbour = scenes[index + 1] ?? scenes[index - 1];
      update((current) => removeScene(current, index));
      open(scene.id === openId ? (neighbour?.id ?? null) : openId);
    },
    move: (index, delta) => {
      const to = index + delta;
      if (to < 0 || to >= scenes.length) return;
      // The first scene may be open without having been chosen: chosen now, it stays open at its new place.
      place.select(openId);
      focusAfterRender({ kind: 'element', element: document.activeElement });
      update((current) => moveScene(current, index, delta));
      const text = `Scene ${index + 1} moved to position ${to + 1}.`;
      // A repeated identical message is read again only when its text changes.
      setAnnouncement((previous) => (previous === text ? `${text}\u00a0` : text));
    },
    openFirst: () => open(null),
    openAt: open,
    focusTitle: () => focusAfterRender({ kind: 'open-scene' }),
  };
}
