'use client';

import type { StoryLine } from '@visual-flow/story-core';
import { StoryViewer } from '../StoryViewer';
import { CompileIssues } from './CompileIssues';
import type { StoryReview } from './review';
import { Storyboard } from './Storyboard';
import { hash, type Compiled } from './use-compiled';
import type { LabVoice } from './use-lab-voice';
import type { SavedVoice } from './use-saved-voice';
import { VoiceNotice } from './VoiceNotice';
import { voiceNotice } from './voice-notice-text';

export type LabTab = 'play' | 'storyboard';

interface LabStageProps {
  name: string | null;
  compiled: Compiled;
  lines: readonly StoryLine[];
  savedVoice: SavedVoice;
  labVoice: LabVoice;
  tab: LabTab;
  onTabChange: (tab: LabTab) => void;
  review: StoryReview;
  onReview: (review: StoryReview) => void;
  onOpenVoice: () => void;
  /** The story is being revised: a note or an approval would be lost. */
  isLocked: boolean;
}

/** The right side of the lab: the story on screen, as a storyboard or in the player. */
export function LabStage({ name, compiled, lines, savedVoice, labVoice, tab, onTabChange, review, onReview, onOpenVoice, isLocked }: LabStageProps) {
  const voiced = labVoice.project;
  const notice = voiceNotice(name, savedVoice, labVoice);
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
      <header className="sticky top-0 z-10 flex flex-wrap items-baseline gap-3 bg-stone-200 pb-2">
        <h1 className="text-lg font-semibold">Script lab</h1>
        {compiled.ok ? <span data-testid="compile-summary" className="text-sm text-slate-600">{compiled.summary}</span> : null}
        <div role="tablist" aria-label="View" className="ml-auto flex gap-1 text-sm">
          {(['storyboard', 'play'] as const).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={tab === item}
              onClick={() => onTabChange(item)}
              className={`rounded-md px-3 py-1 capitalize ${tab === item ? 'bg-slate-900 text-white' : 'bg-white text-slate-700'}`}
            >
              {item}
            </button>
          ))}
          {tab === 'storyboard' && name ? (
            <a href={`/lab/storyboard?script=${encodeURIComponent(name)}`} target="_blank" rel="noreferrer" className="rounded-md bg-white px-3 py-1 text-slate-700">
              Print view
            </a>
          ) : null}
        </div>
      </header>
      {!compiled.ok ? (
        <CompileIssues issues={compiled.issues} />
      ) : tab === 'play' && voiced ? (
        <>
          {notice ? (
            <VoiceNotice
              notice={notice}
              onOpenVoice={onOpenVoice}
              onMatchAgain={() => void savedVoice.matchAgain(lines.map((line) => line.text))}
              isBusy={savedVoice.busy}
              problem={savedVoice.problem}
            />
          ) : null}
          <StoryViewer key={`${compiled.key}-${voiced.voice ? hash(JSON.stringify(voiced.voice)) : ''}`} project={voiced} soundUrl={savedVoice.sound?.url} voiceLabel={savedVoice.origin.source === 'generated' ? 'Generated voice' : undefined} />
        </>
      ) : (
        <fieldset disabled={isLocked} aria-label="Storyboard" className="min-w-0 disabled:opacity-60">
          <Storyboard project={compiled.project} script={compiled.script} review={review} onReview={onReview} />
        </fieldset>
      )}
    </div>
  );
}
