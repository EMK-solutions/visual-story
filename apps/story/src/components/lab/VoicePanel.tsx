'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { StoryLine } from '@visual-flow/story-core';
import { storyChange } from '@/lib/voice-change';
import { pauseOtherSounds } from '../single-sound';
import { PanelSection } from './PanelSection';
import type { EndReason, RecordedSound } from '../voice/recording';
import { LineList, PRIMARY_BUTTON, RecordingBar, SECONDARY_BUTTON } from './VoiceControls';
import { SavedView, TakeView } from './VoiceViews';
import { useObjectUrl } from './use-object-url';
import { useRecorder } from '../voice/use-recorder';
import type { SavedVoice } from './use-saved-voice';
import { voiceMeta } from './voice-text';

interface Take {
  sound: RecordedSound;
  /** The story's lines when Record was pressed. */
  lines: string[];
}

interface VoicePanelProps {
  name: string | null;
  /** `null` when the story does not compile. */
  lines: StoryLine[] | null;
  /** The recording beside the story. The Play tab uses it too, so the lab loads it. */
  saved: SavedVoice;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A draft is under way. It opens its story when it is finished, so nothing may be recorded for this one. */
  isDrafting?: boolean;
  /** Is there a recording, or one being made, that is not saved? It is lost when another story opens. */
  onUnsavedChange?: (isUnsaved: boolean) => void;
}

/** Said when a new recording ended by itself: it may be a fragment, so the take that waited stays. */
const KEPT_EARLIER: Record<EndReason, string> = {
  disconnected: 'The microphone was disconnected. The earlier recording was kept, not the new one.',
  failed: 'The recording stopped. The earlier recording was kept, not the new one.',
};

function Hint({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="text-xs text-slate-600">
      {children}
    </p>
  );
}

/** Step 4 of the lab's side panel: record the story's lines, listen, transcribe. */
export function VoicePanel({ name, lines, saved, open, onOpenChange, isDrafting = false, onUnsavedChange }: VoicePanelProps) {
  const texts = (lines ?? []).map((line) => line.text);
  const [take, setTake] = useState<Take | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const pressedRef = useRef<string[]>([]);
  const [keptNotice, setKeptNotice] = useState<string | null>(null);
  const recorder = useRecorder((sound, endedBy) => {
    // An almost silent one is nothing to keep.
    if (take === null || take.sound.isSilent || endedBy === null) return setTake({ sound, lines: pressedRef.current });
    // It says that the new one was kept.
    recorder.clearProblem();
    setKeptNotice(KEPT_EARLIER[endedBy]);
  });
  const takeUrl = useObjectUrl(take?.sound.wav ?? null);

  const isRecording = recorder.state.kind === 'recording';
  const isChanged = lines !== null && saved.record !== null && storyChange(saved.record.lines, texts) !== null;
  const meta = isRecording ? 'recording' : take ? 'not saved' : voiceMeta(saved.record, saved.hasSound, isChanged);
  const problem = recorder.problem ?? keptNotice ?? saved.problem;
  const canRecord = lines !== null;
  const isUnsaved = take !== null || recorder.state.kind !== 'idle';

  useEffect(() => {
    if (!isUnsaved) return;
    onUnsavedChange?.(true);
    return () => onUnsavedChange?.(false);
  }, [isUnsaved, onUnsavedChange]);

  function clearRecorderWords() {
    recorder.clearProblem();
    setKeptNotice(null);
  }

  function record() {
    setKeptNotice(null);
    saved.clearProblem();
    // The microphone would hear them.
    pauseOtherSounds(document, null);
    pressedRef.current = texts;
    void recorder.start();
  }

  async function transcribe() {
    clearRecorderWords();
    setIsTranscribing(true);
    try {
      const isSaved = await saved.transcribe(take ? { wav: take.sound.wav, lines: take.lines } : null);
      if (isSaved) setTake(null);
    } finally {
      setIsTranscribing(false);
    }
  }

  function discard() {
    clearRecorderWords();
    saved.clearProblem();
    setTake(null);
  }

  function remove() {
    if (!window.confirm(saved.origin.source === 'generated' ? 'Delete the generated voice and its words?' : 'Delete the recording and its words?')) return;
    recorder.clearProblem();
    void saved.remove();
  }

  /** What is going on comes first: a script that stops compiling must not hide Stop or a take. */
  function content(): ReactNode {
    if (name === null) return <Hint>Save the story first (3 · Script). The recording is stored beside it.</Hint>;
    if (recorder.state.kind === 'asking') return <Hint>Allow the microphone in the browser.</Hint>;
    if (recorder.state.kind === 'recording') {
      return (
        <>
          <RecordingBar seconds={recorder.state.seconds} level={recorder.state.level} onStop={recorder.stop} />
          <LineList lines={pressedRef.current} isReading />
        </>
      );
    }
    if (recorder.state.kind === 'converting') return <Hint>Preparing the recording…</Hint>;
    if (isTranscribing) {
      const url = takeUrl ?? saved.sound?.url;
      return (
        <>
          {url ? <audio controls src={url} className="w-full" /> : null}
          <Hint>Transcribing… A short recording takes a few seconds, 5 minutes can take a minute or two.</Hint>
        </>
      );
    }
    const actions = { canRecord: canRecord && !isDrafting, onTranscribe: () => void transcribe(), onRecord: record };
    if (take) return <TakeView url={takeUrl} sound={take.sound} onDiscard={discard} {...actions} />;
    if (saved.sound) return <SavedView url={saved.sound.url} record={saved.record} origin={saved.origin} busy={saved.busy} onRemove={remove} {...actions} />;
    if (saved.isLoading) return <Hint>Loading the recording…</Hint>;
    if (saved.isLoadFailed) {
      return (
        <>
          <Hint>The saved recording could not be loaded.</Hint>
          <button type="button" onClick={saved.reload} className={`${SECONDARY_BUTTON} self-start`}>
            Try again
          </button>
        </>
      );
    }
    if (!canRecord) return null;
    return (
      <>
        <button type="button" disabled={isDrafting} onClick={record} className={`${PRIMARY_BUTTON} self-start`}>
          Record
        </button>
        <LineList lines={texts} />
      </>
    );
  }

  return (
    <PanelSection
      title="4 · Voice"
      meta={meta}
      open={open}
      onOpenChange={(next) => {
        if (!next) recorder.stop();
        onOpenChange(next);
      }}
    >
      {content()}
      {name !== null && !canRecord && !isRecording ? <Hint>Fix the script first.</Hint> : null}
      {problem ? (
        <p role="alert" className="whitespace-pre-line text-xs text-red-700">
          {problem}
        </p>
      ) : null}
    </PanelSection>
  );
}
