'use client';

import { useState } from 'react';
import type { Staging } from '@visual-flow/story-core';
import { withRoomOf, type StoryFormat } from '@/lib/story-format';
import { LayoutOptions } from './LayoutOptions';
import { LayoutPicture } from './LayoutPicture';
import { TEXT_BUTTON } from './option-card';
import { PAGE_BUTTON } from './page-field';
import { chosenLayoutCard, sceneLayoutCards, sceneLayoutView } from './scene-layout';
import { ScopeMark } from './ScopeMark';
import { useSectionToggle } from './use-section-toggle';

export interface SceneLayoutProps {
  scene: { staging?: Staging };
  format: StoryFormat;
  /** Undefined: as the story. The room for the animation is the story's, so a choice has none. */
  onChange: (staging: Staging | undefined) => void;
}

const NO_ROOM: Staging = { kind: 'content' };
const NOT_DRAWN = 'Nothing is drawn, so "What the picture shows" is not used.';

/** Where the speaker is in this scene: one line, and all layouts in place after *Change*. */
export function SceneLayout({ scene, format, onChange }: SceneLayoutProps) {
  const [isOpen, setOpen] = useState(false);
  const { section, row, button, onKeyDown } = useSectionToggle<HTMLDivElement>({ isOpen, onToggle: () => setOpen((open) => !open) });
  const view = sceneLayoutView(scene, format);
  return (
    <div ref={section} onKeyDown={onKeyDown} className={`flex shrink-0 flex-col gap-2.5 ${isOpen ? 'pb-2' : ''}`}>
      <div ref={row} className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-700">
        {isOpen ? null : <LayoutPicture shape={view.shape} staging={view.staging} className="h-10" />}
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span>{`Layout: ${view.words}`}</span>
          {view.isAsStory ? <span className="text-[13px] text-slate-600">as the story</span> : null}
        </span>
        <ScopeMark of="this" />
        {view.staging.kind === 'speaker' ? <span className="text-[13px] text-slate-600">{NOT_DRAWN}</span> : null}
        <button ref={button} type="button" aria-expanded={isOpen} aria-label={isOpen ? 'Done with layout' : 'Change layout'} onClick={() => setOpen(!isOpen)} className={isOpen ? `${PAGE_BUTTON} ml-auto` : TEXT_BUTTON}>
          {isOpen ? 'Done' : 'Change'}
        </button>
      </div>
      {isOpen ? (
        <LayoutOptions
          legend="Layout of this scene"
          shape={view.shape}
          cards={sceneLayoutCards(scene, format)}
          chosen={chosenLayoutCard(view)}
          isCompact
          onChoose={({ id, staging }) => onChange(id === 'story' ? undefined : withRoomOf(staging, NO_ROOM))}
        />
      ) : null}
    </div>
  );
}
