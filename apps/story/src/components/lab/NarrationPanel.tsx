'use client';

import { useId } from 'react';
import { SPEECH_VOICES, scriptProblem, type SpeechVoice } from '@/lib/narration';
import { withoutPeriod } from './animation-draft';
import { DraftProgress } from './DraftProgress';
import { SegmentList } from './SegmentList';
import type { NarrationViewState } from './narration-view';
import type { AnimationDraft } from './use-animation-draft';
import type { NarrationState } from './use-narration';
import { usePlayFrom } from './use-play-from';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from './VoiceControls';

/** A start can be a little late, and the first sound must not be cut. */
export const PLAY_LEAD_SECONDS = 0.1;

/** Scene lines are optional: the model then makes these scenes; they are never read aloud. */
const SCRIPT_PLACEHOLDER = 'Write or paste what the voice should say.\n\nOptional scenes: a line "# Title" starts a scene, lines "> …" say what it should show. They are never read aloud.';
const PRIVACY = 'Sends the text and the voice to Google. With a free key, Google may use them to improve its products. Draft animation also sends the text to the chosen model.';
const PROGRESS: Record<'speaking' | 'timing', string> = {
  speaking: 'Making the voice… This takes about a quarter of the speaking time.',
  timing: 'Finding the time of each segment…',
};
const STATE_TEXT: Partial<Record<NarrationViewState, string>> = {
  untimed: 'The voice is saved, but its words have no times yet.',
  changed: 'The text has changed since the voice was made. Make the voice again to hear it.',
  unmatched: 'The voice does not fit the script. Make it again.',
};

interface NarrationPanelProps {
  narration: NarrationState;
  /** The open saved story and its spoken lines, or null. */
  story: { name: string; lines: readonly string[] } | null;
  draft: AnimationDraft;
  /** Another request to a model is under way; a draft waits for it. */
  isBlocked: boolean;
  /** Why no draft may be made now, in words, or null. */
  hold: string | null;
  /** Which model makes the pictures, or null while that is not known. */
  pictures: string | null;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed === '' ? 0 : trimmed.split(/\s+/).length;
}

const isSpeechVoice = (value: string): value is SpeechVoice => (SPEECH_VOICES as readonly string[]).includes(value);

/** Your script becomes a voice, and a draft animation: the text, the voice, the script cut into segments with their times, and the progress of the draft. */
export function NarrationPanel({ narration, story, draft, isBlocked, hold, pictures }: NarrationPanelProps) {
  const { name, text, voice, view, step } = narration;
  const { playerRef, playFrom } = usePlayFrom();
  const reasonId = useId();
  const holdId = useId();
  const reason = scriptProblem(text);
  const shownHold = reason === null ? hold : null;
  const isDrafting = draft.phase !== null;
  const isRunning = step !== 'idle' || isDrafting;
  const words = countWords(text);
  const lines = story?.lines.filter((line) => line.trim() !== '') ?? [];
  const isGenerated = voice.origin.source === 'generated';
  const stateText = isDrafting ? undefined : STATE_TEXT[view.state];
  // The note of the draft gives the reason already.
  const problem = narration.problem !== null && (isDrafting || draft.note?.includes(withoutPeriod(narration.problem))) ? null : narration.problem;

  return (
    <>
      <p className="text-xs text-slate-600">Your script becomes a voice. A line break starts a new segment.</p>
      <select
        aria-label="Saved script"
        value={name ?? ''}
        disabled={isRunning}
        onChange={(event) => void narration.open(event.target.value || null)}
        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm disabled:opacity-40"
      >
        <option value="">New script</option>
        {name !== null && !narration.saved.includes(name) ? <option value={name}>{name} (not saved yet)</option> : null}
        {narration.saved.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
      <textarea
        aria-label="Script text"
        value={text}
        disabled={isDrafting}
        onChange={(event) => narration.setText(event.target.value)}
        rows={8}
        placeholder={SCRIPT_PLACEHOLDER}
        className="rounded-md border border-slate-300 bg-white p-2 text-sm disabled:opacity-60"
      />
      {story && text.trim() === '' && lines.length > 0 ? (
        <button type="button" disabled={isRunning} onClick={() => narration.useLines(story.name, lines)} className={`${SECONDARY_BUTTON} self-start`}>
          Use the lines of “{story.name}”
        </button>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Voice"
          value={narration.speaker}
          disabled={isDrafting}
          onChange={(event) => isSpeechVoice(event.target.value) && narration.setSpeaker(event.target.value)}
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm disabled:opacity-40"
        >
          {SPEECH_VOICES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={isRunning || voice.busy || reason !== null}
          aria-describedby={reason ? reasonId : undefined}
          onClick={() => void narration.makeVoice()}
          className={PRIMARY_BUTTON}
        >
          {voice.hasSound ? 'Make voice again' : 'Make voice'}
        </button>
        <button
          type="button"
          disabled={isRunning || isBlocked || voice.busy || reason !== null || hold !== null}
          aria-describedby={reason ? reasonId : shownHold ? holdId : undefined}
          onClick={() => void draft.run()}
          className={PRIMARY_BUTTON}
        >
          Draft animation
        </button>
        <span className="ml-auto text-xs text-slate-500">
          {words} {words === 1 ? 'word' : 'words'}
        </span>
      </div>
      {pictures ? <p className="text-[11px] text-slate-500">{pictures}</p> : null}
      {reason ? (
        <p id={reasonId} className="text-xs text-slate-600">
          {reason}
        </p>
      ) : null}
      {shownHold ? (
        <p id={holdId} className="text-xs text-slate-600">
          {shownHold}
        </p>
      ) : null}
      {step !== 'idle' && !isDrafting ? (
        <p role="status" className="text-xs text-slate-600">
          {PROGRESS[step]}
        </p>
      ) : null}
      <DraftProgress draft={draft} />
      <p className="text-[11px] text-slate-500">{PRIVACY}</p>
      {voice.sound ? (
        <>
          <audio ref={playerRef} controls src={voice.sound.url} className="w-full" />
          <p className="text-xs text-slate-600">
            {isGenerated ? `Voice: ${voice.origin.voice ?? 'generated'}` : 'Your recording'}
            {name ? ` · saved as ${name}` : ''}
          </p>
        </>
      ) : null}
      {stateText ? (
        <p role="status" className="text-xs text-slate-600">
          {stateText}
        </p>
      ) : null}
      {view.state === 'untimed' && !isDrafting ? (
        <button type="button" disabled={isRunning || voice.busy} onClick={() => void narration.findTimes()} className={`${SECONDARY_BUTTON} self-start`}>
          Find the times
        </button>
      ) : null}
      {view.segments.length > 0 ? <SegmentList segments={view.segments} onPlayFrom={(seconds) => playFrom(Math.max(0, seconds - PLAY_LEAD_SECONDS))} /> : null}
      {problem ? (
        <p role="alert" className="whitespace-pre-line text-xs text-red-700">
          {problem}
        </p>
      ) : null}
      {voice.isLoadFailed ? (
        <button type="button" disabled={isRunning || voice.isLoading} onClick={voice.reload} className={`${SECONDARY_BUTTON} self-start`}>
          Try again
        </button>
      ) : null}
    </>
  );
}
