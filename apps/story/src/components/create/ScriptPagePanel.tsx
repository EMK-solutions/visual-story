'use client';

import type { ReactNode } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { DraftPage } from './DraftPage';
import type { ProposalSource } from './proposal-words';
import { ScriptSplitPage } from './ScriptSplitPage';
import type { RecordingsState } from './use-recordings';
import type { SceneDraftState } from './use-scene-draft';
import type { SceneProposalState } from './use-scene-proposal';
import type { ScriptToolsState } from './use-script-tools';
import type { SplitDraftState } from './use-split-draft';
import type { StoryVoiceState } from './use-story-voice';
import { VoicePanel } from './VoicePanel';

/** What the pages about the voice need. */
export interface StorySound {
  storyboardId: string;
  scenes: StoryboardScene[];
  voice: StoryVoiceState;
  recordings: RecordingsState;
}

export interface ScriptPagePanelProps {
  tools: Pick<ScriptToolsState, 'page' | 'close'>;
  scenes: StoryboardScene[];
  /** Null: there is no voice here. */
  sound: StorySound | null;
  rows: readonly SceneVoiceRow[];
  sceneDraft?: SceneDraftState;
  splitDraft?: SplitDraftState;
  proposal?: SceneProposalState;
  onSpeech: (sceneId: string, speech: string) => void;
  /** The way from the Voice panel to *Scenes from recordings*. */
  onMakeScenes?: () => void;
  /** The first of the new scenes, how many there are, and what they were made from. */
  onMade: (sceneId: string, count: number, source: ProposalSource) => void;
  /** While none of these pages is open. */
  children: ReactNode;
}

/** In the place of the scene: the voice of the story, new scenes from recordings, or those from a pasted script. */
export function ScriptPagePanel({ tools: { page, close }, scenes, sound, rows, sceneDraft, splitDraft, proposal, onSpeech, onMakeScenes, onMade, children }: ScriptPagePanelProps) {
  if (page === 'split' && splitDraft !== undefined) {
    return <ScriptSplitPage scenes={scenes} splitDraft={splitDraft} proposal={proposal} onClose={close} onMade={(sceneId, count) => onMade(sceneId, count, 'script')} />;
  }
  if (page === 'recordings' && sound !== null && sceneDraft !== undefined) {
    return <DraftPage {...sound} sceneDraft={sceneDraft} proposal={proposal} onClose={close} onMade={(sceneId, count) => onMade(sceneId, count, 'recordings')} />;
  }
  if (page === 'voice' && sound !== null && scenes.length > 0) {
    return <VoicePanel {...sound} rows={rows} onSpeech={onSpeech} onMakeScenes={onMakeScenes} onClose={close} />;
  }
  return children;
}
