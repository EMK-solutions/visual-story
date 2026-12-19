'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { SCENE_LIMITS, type StoryboardScene } from '@/lib/storyboard-doc';
import { newSceneId } from '@/lib/storyboard-scenes';
import { CopyScript } from './CopyScript';
import { ExamplePicker } from './ExamplePicker';
import { SceneCard } from './SceneCard';
import { SceneTotals } from './SceneTotals';
import { ScriptImport } from './ScriptImport';
import { addScene, canAddScene, duplicateScene, moveScene, removeScene, updateScene } from './scene-list';

export type ScenesUpdate = (change: (scenes: StoryboardScene[]) => StoryboardScene[]) => void;

export interface ScenesStepProps {
  scenes: StoryboardScene[];
  update: ScenesUpdate;
  /** The storyboard's name and a rename, for *Start from an example*. */
  name: string;
  rename: (name: string) => void;
}

/** What gets focus after the next render: a scene's title, the Add button, or the element that had focus. */
type FocusTarget = { kind: 'title'; id: string } | { kind: 'add' } | { kind: 'element'; element: Element | null; fallbackId: string };

const nextId = (scenes: readonly StoryboardScene[]): string => newSceneId(new Set(scenes.map((scene) => scene.id)));
const labelOf = (scene: StoryboardScene, index: number): string => (scene.title.trim() === '' ? `Scene ${index + 1}` : scene.title);
const hasWords = (scene: StoryboardScene): boolean => scene.shows.trim() !== '' || scene.speech.trim() !== '';

export function ScenesStep({ scenes, update, name, rename }: ScenesStepProps) {
  const root = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const target = useRef<FocusTarget | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const [announcement, setAnnouncement] = useState('');
  const [notices, setNotices] = useState<string[]>([]);
  const canAdd = canAddScene(scenes);

  const focusAfterRender = (next: FocusTarget) => {
    target.current = next;
    setFocusTick((tick) => tick + 1);
  };

  useLayoutEffect(() => {
    const wanted = target.current;
    target.current = null;
    if (!wanted) return;
    const title = (id: string) => root.current?.querySelector<HTMLElement>(`[data-scene-id="${id}"] [data-field="title"]`) ?? null;
    if (wanted.kind === 'add') addButton.current?.focus();
    else if (wanted.kind === 'title') title(wanted.id)?.focus();
    else {
      const element = wanted.element;
      const stillThere = element instanceof HTMLElement && element.isConnected && !(element as HTMLButtonElement).disabled;
      (stillThere ? element : title(wanted.fallbackId))?.focus();
    }
  }, [focusTick]);

  const add = () => {
    const id = nextId(scenes);
    update((current) => addScene(current, id));
    focusAfterRender({ kind: 'title', id });
  };
  const duplicate = (index: number) => {
    const id = nextId(scenes);
    update((current) => duplicateScene(current, index, id));
    focusAfterRender({ kind: 'title', id });
  };
  const remove = (index: number) => {
    const scene = scenes[index];
    if (hasWords(scene) && !window.confirm(`Delete scene ${index + 1} "${labelOf(scene, index)}"? Its words go with it.`)) return;
    const neighbour = scenes[index + 1] ?? scenes[index - 1];
    update((current) => removeScene(current, index));
    focusAfterRender(neighbour ? { kind: 'title', id: neighbour.id } : { kind: 'add' });
  };
  const move = (index: number, delta: -1 | 1) => {
    const to = index + delta;
    if (to < 0 || to >= scenes.length) return;
    focusAfterRender({ kind: 'element', element: document.activeElement, fallbackId: scenes[index].id });
    update((current) => moveScene(current, index, delta));
    const text = `Scene ${index + 1} moved to position ${to + 1}.`;
    // A repeated identical message is read again only when its text changes.
    setAnnouncement((previous) => (previous === text ? `${text}\u00a0` : text));
  };

  return (
    <div ref={root} className="flex flex-col gap-3">
      <SceneTotals scenes={scenes} />
      {scenes.length === 0 ? <p className="text-sm text-slate-500">No scenes yet. Add one, paste a script or start from an example.</p> : null}
      {scenes.map((scene, index) => (
        <SceneCard
          key={scene.id}
          scene={scene}
          position={index}
          count={scenes.length}
          canAdd={canAdd}
          onChange={(patch) => update((current) => updateScene(current, scene.id, patch))}
          onMove={(delta) => move(index, delta)}
          onDuplicate={() => duplicate(index)}
          onDelete={() => remove(index)}
        />
      ))}
      <div className="flex flex-wrap items-start gap-2">
        <button ref={addButton} type="button" disabled={!canAdd} onClick={add} className="rounded-md border border-slate-300 px-3 py-1 text-sm disabled:opacity-40">
          Add scene
        </button>
        <ScriptImport scenes={scenes} update={update} onNotices={setNotices} />
        <CopyScript scenes={scenes} />
        <ExamplePicker scenes={scenes} update={update} name={name} rename={rename} onNotices={setNotices} />
        {canAdd ? null : <p className="text-xs text-slate-500">{`A storyboard holds at most ${SCENE_LIMITS.scenes} scenes.`}</p>}
      </div>
      {notices.length > 0 ? (
        <ul className="list-disc pl-5 text-xs text-slate-600">
          {notices.map((notice) => (
            <li key={notice}>{notice}</li>
          ))}
        </ul>
      ) : null}
      <p aria-live="polite" className="text-xs text-slate-500">
        {announcement}
      </p>
    </div>
  );
}
