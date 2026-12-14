'use client';

import { useId } from 'react';
import { SPEECH_VOICES, scriptProblem, type SpeechVoice } from '@/lib/narration';
import { SegmentList } from './SegmentList';
import type { NarrationViewState } from './narration-view';
import type { NarrationState } from './use-narration';
import { usePlayFrom } from './use-play-from';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from './VoiceControls';

/** A start can be a little late, and the first sound must not be cut. */
export const PLAY_LEAD_SECONDS = 0.1;

const PRIVACY = 'Sends the text and the voice to Google. With a free key, Google may use them to improve its products.';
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
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed === '' ? 0 : trimmed.split(/\s+/).length;
}

const isSpeechVoice = (value: string): value is SpeechVoice => (SPEECH_VOICES as readonly string[]).includes(value);

/** Your script becomes a voice: the text, the voice, and the script cut into segments with their times. */
export function NarrationPanel({ narration, story }: NarrationPanelProps) {
  const { name, text, voice, view, step } = narration;
  const { playerRef, playFrom } = usePlayFrom();
  const reasonId = useId();
  const reason = scriptProblem(text);
  const isRunning = step !== 'idle';
  const words = countWords(text);
  const lines = story?.lines.filter((line) => line.trim() !== '') ?? [];
  const isGenerated = voice.origin.source === 'generated';
  const stateText = STATE_TEXT[view.state];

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
        onChange={(event) => narration.setText(event.target.value)}
        rows={8}
        placeholder="Write or paste what the voice should say."
        className="rounded-md border border-slate-300 bg-white p-2 text-sm"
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
          onChange={(event) => isSpeechVoice(event.target.value) && narration.setSpeaker(event.target.value)}
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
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
        <span className="ml-auto text-xs text-slate-500">
          {words} {words === 1 ? 'word' : 'words'}
        </span>
      </div>
      {reason ? (
        <p id={reasonId} className="text-xs text-slate-600">
          {reason}
        </p>
      ) : null}
      {step !== 'idle' ? (
        <p role="status" className="text-xs text-slate-600">
          {PROGRESS[step]}
        </p>
      ) : null}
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
      {view.state === 'untimed' ? (
        <button type="button" disabled={isRunning || voice.busy} onClick={() => void narration.findTimes()} className={`${SECONDARY_BUTTON} self-start`}>
          Find the times
        </button>
      ) : null}
      {view.segments.length > 0 ? <SegmentList segments={view.segments} onPlayFrom={(seconds) => playFrom(Math.max(0, seconds - PLAY_LEAD_SECONDS))} /> : null}
      {narration.problem ? (
        <p role="alert" className="whitespace-pre-line text-xs text-red-700">
          {narration.problem}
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
