'use client';

import { useLayoutEffect, useRef } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { CopyScript } from './CopyScript';
import { ExamplePicker } from './ExamplePicker';
import { PAGE_BUTTON } from './page-field';
import type { ScenesUpdate } from './scene-list';
import { ScriptImport, type ScriptSplitProps } from './ScriptImport';
import { StartFromRecordings, type StartFromRecordingsProps } from './StartFromRecordings';
import { ToolSection } from './ToolSection';

export interface ScriptToolsProps {
  scenes: StoryboardScene[];
  update: ScenesUpdate;
  name: string;
  rename: (name: string) => void;
  /** The script in the box, and a change of it. */
  text: string;
  onText: (text: string) => void;
  /** After an import or an example, with what to say about it. */
  onImported: (notices: string[]) => void;
  /** *Write the first scene*: only for an empty storyboard. */
  onFirstScene: () => void;
  /** *Start from recordings*, also for an empty storyboard; left out: there is no voice here. */
  start?: StartFromRecordingsProps;
  /** *Split into scenes*; left out: it is not offered. */
  split?: ScriptSplitProps;
  /** *Done*: only when there are scenes. */
  onClose: () => void;
}

const PRIMARY = 'min-h-10 w-fit rounded-md border border-slate-900 bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-700';

/** In the place of the scene: reads a whole script in, or copies it out. For an empty storyboard, the ways to start. */
export function ScriptTools({ scenes, update, name, rename, text, onText, onImported, onFirstScene, start, split, onClose }: ScriptToolsProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const isEmpty = scenes.length === 0;

  // Opened by its link: the focus follows. The page of an empty storyboard was not asked for and takes none.
  const wasOpened = useRef(!isEmpty);
  useLayoutEffect(() => {
    if (wasOpened.current) heading.current?.focus();
  }, []);

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <div className="flex min-h-11 items-center gap-3">
        <h2 ref={heading} tabIndex={-1} className="flex-1 rounded text-2xl font-semibold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
          {isEmpty ? 'Start the script' : 'Import or copy the script'}
        </h2>
        {isEmpty ? null : (
          <button type="button" onClick={onClose} className={PAGE_BUTTON}>
            Done
          </button>
        )}
      </div>
      {isEmpty ? (
        <button type="button" data-first-scene onClick={onFirstScene} className={PRIMARY}>
          Write the first scene
        </button>
      ) : null}
      {isEmpty && start !== undefined ? <StartFromRecordings {...start} /> : null}
      <ToolSection title="Paste or open a script">
        <ScriptImport scenes={scenes} update={update} text={text} onText={onText} onImported={onImported} split={split} />
      </ToolSection>
      <ToolSection title="Start from an example">
        <ExamplePicker scenes={scenes} update={update} name={name} rename={rename} onImported={onImported} />
      </ToolSection>
      {isEmpty ? null : (
        <ToolSection title="Copy as text">
          <CopyScript scenes={scenes} />
        </ToolSection>
      )}
    </div>
  );
}
