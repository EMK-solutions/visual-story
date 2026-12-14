'use client';

import { splitSegments } from '@visual-flow/story-core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { scriptProblem } from '@/lib/narration';
import type { VoiceRecord } from '@/lib/voice-record';
import { draftName, draftProblem, segmentSecondsOf, withoutPeriod } from './animation-draft';
import { draftFromNarration, fetchScriptNames, saveScript, type DraftOutlineResponse, type ModelChoice } from './lab-api';
import { narrationView } from './narration-view';
import { EMPTY_REVIEW } from './review';
import { checkSpecText } from './SpecPanel';
import { saveStoryFiles } from './story-files';
import type { TestRun } from './test-runs';
import { mayReplaceScript, type NarrationState } from './use-narration';
import { fetchVoice, saveVoiceLines } from './voice-api';

export type DraftPhase = 'voice' | 'times' | 'pictures' | 'saving';

export interface AnimationDraft {
  /** What runs now; null: nothing. */
  phase: DraftPhase | null;
  /** Finished phases with the seconds they took. */
  done: readonly { phase: DraftPhase; seconds: number }[];
  /** The draft goes on without a voice or its times: why. */
  note: string | null;
  problem: string | null;
  run: () => Promise<void>;
}

export interface AnimationDraftOptions {
  narration: NarrationState;
  model: ModelChoice | null;
  /** Logs the attempt to draft the script `name`; answers the run. */
  onAttempt: (text: string, seconds: number[] | null, result: DraftOutlineResponse | Error, name: string) => TestRun | null;
  /** The files are saved: show the story. */
  onSaved: (name: string, run: TestRun | null) => Promise<void>;
}

type Shown = Omit<AnimationDraft, 'run'>;

const NOTHING: Shown = { phase: null, done: [], note: null, problem: null };

const replaceStoryQuestion = (name: string): string => `A story is already saved as "${name}". Replace its pictures, your edits and its review with a new draft?`;
const noVoiceNote = (reason: string): string =>
  `No voice: ${withoutPeriod(reason)}. The draft uses estimated times. Make the voice later and draft again, or play it without sound.`;
const noTimesNote = (reason: string): string => `The voice is saved, but its times were not found: ${withoutPeriod(reason)}. The draft uses estimated times.`;
const NO_FIT_NOTE = 'The voice is saved, but it does not fit the script. The draft uses estimated times.';

const toError = (error: unknown): Error => (error instanceof Error ? error : new Error('The request failed.'));
const textsOf = (text: string): string[] => splitSegments(text).map((segment) => segment.text);

/** The author said No, or left the page. Ends the draft without a message. */
class Stopped extends Error {}

interface Progress {
  /** Starts a phase; the one before it is finished, unless `isFailed`. */
  enter: (phase: DraftPhase, isFailed?: boolean) => void;
  tell: (change: Partial<Pick<Shown, 'note' | 'problem'>>) => void;
}

interface Flow {
  text: string;
  /** The panel as it is now: every call changes it. */
  narration: () => NarrationState;
  progress: Progress;
}

/** The name to save the draft under. Every question that does not need the voice is asked here, before anything is sent. */
async function chosenName({ text, narration }: Flow): Promise<string> {
  // An error ends the draft: without the names, something could be replaced unasked.
  const [scripts, narrations, specs] = await Promise.all([fetchScriptNames('script'), fetchScriptNames('narration'), fetchScriptNames('spec')]);
  const { name, isFromStory, saved } = narration();
  const target = draftName(text, { name, isFromStory }, [...scripts, ...narrations, ...specs]);
  if ((scripts.includes(target) || specs.includes(target)) && !window.confirm(replaceStoryQuestion(target))) throw new Stopped();
  // A script that the panel does not list has come there meanwhile, so the author has not seen it.
  if (narrations.includes(target) && !saved.includes(target) && !(await mayReplaceScript(target, text))) throw new Stopped();
  return target;
}

interface DraftVoice {
  record: VoiceRecord | null;
  hasVoice: boolean;
  note: string | null;
  /** Making the voice saved the script, too. */
  isScriptSaved: boolean;
}

/** The voice saved under `name` when it fits the text; otherwise its times are found, or it is made. */
async function voiceFor(name: string, { text, narration, progress }: Flow): Promise<DraftVoice> {
  const saved = await fetchVoice(name);
  const { state } = narrationView(text, saved);
  if (state === 'ready') return { record: saved.record, hasVoice: true, note: null, isScriptSaved: false };
  // Under another name than the one in the panel, nobody knows whose words the sound has.
  if (state === 'untimed' && narration().name === name) {
    const outcome = await narration().findTimes();
    if (outcome.kind === 'untimed') return { record: null, hasVoice: true, note: noTimesNote(outcome.reason), isScriptSaved: false };
    if (outcome.kind !== 'ready') throw new Stopped();
    const timed = await fetchVoice(name);
    if (narrationView(text, timed).state === 'ready') return { record: timed.record, hasVoice: true, note: null, isScriptSaved: false };
    progress.enter('voice');
  }
  const outcome = await narration().makeVoice(name);
  if (outcome.kind === 'stopped') throw new Stopped();
  if (outcome.kind === 'no-voice') return { record: null, hasVoice: false, note: noVoiceNote(outcome.reason), isScriptSaved: false };
  if (outcome.kind === 'untimed') return { record: null, hasVoice: true, note: noTimesNote(outcome.reason), isScriptSaved: true };
  return { record: (await fetchVoice(name)).record, hasVoice: true, note: null, isScriptSaved: true };
}

const hasOtherLines = (record: VoiceRecord, texts: readonly string[]): boolean => {
  const read = record.lines.filter((line) => line.trim() !== '');
  return read.length !== texts.length || read.some((line, index) => line !== texts[index]);
};

/** Answers whether there is a story now. When no draft passed, the reason is told. */
async function draftAnimation(flow: Flow, options: Omit<AnimationDraftOptions, 'narration'>): Promise<boolean> {
  const { text, narration, progress } = flow;
  const texts = textsOf(text);
  progress.enter('voice');
  const name = await chosenName(flow);
  const voice = await voiceFor(name, flow);
  const seconds = segmentSecondsOf(texts, voice.record);
  progress.tell({ note: voice.note ?? (seconds === null ? NO_FIT_NOTE : null) });
  // Whatever the model answers, the script is safe.
  if (!voice.isScriptSaved) await saveScript(name, text, 'narration');
  narration().keep(name, text);

  progress.enter('pictures', voice.note !== null);
  const result = await draftFromNarration({ text, seconds }, options.model).catch(toError);
  const run = options.onAttempt(text, seconds, result, name);
  if (result instanceof Error) throw result;
  const check = checkSpecText(result.ok ? (result.outline ?? '') : '');
  if (!result.outline || check.ok !== true) {
    progress.tell({ problem: draftProblem(result, voice.hasVoice) });
    return false;
  }

  progress.enter('saving');
  await saveStoryFiles(name, { narration: text, spec: result.outline, script: JSON.stringify(check.script, null, 2), review: EMPTY_REVIEW });
  if (voice.record && seconds && hasOtherLines(voice.record, texts)) {
    await saveVoiceLines(name, texts);
    narration().voice.reload();
  }
  await options.onSaved(name, run);
  return true;
}

/** *Draft animation*: one press makes the voice, its times, the pictures, and saves and shows the story. */
export function useAnimationDraft(options: AnimationDraftOptions): AnimationDraft {
  const { narration } = options;
  const [shown, setShown] = useState<Shown>(NOTHING);
  const optionsRef = useRef(options);
  const isRunningRef = useRef(false);
  const isGoneRef = useRef(false);
  const currentRef = useRef<{ phase: DraftPhase; startedAt: number } | null>(null);
  useEffect(() => {
    optionsRef.current = options;
  });
  useEffect(() => {
    isGoneRef.current = false;
    return () => {
      isGoneRef.current = true;
    };
  }, []);

  /** Ends the phase that runs, and starts the next one. */
  const change = useCallback((next: DraftPhase | null, isFailed: boolean) => {
    const before = currentRef.current;
    currentRef.current = next === null ? null : { phase: next, startedAt: performance.now() };
    const finished = before && !isFailed ? { phase: before.phase, seconds: Math.round((performance.now() - before.startedAt) / 1000) } : null;
    setShown((current) => {
      const done = current.done.filter((item) => item.phase !== finished?.phase && item.phase !== next);
      return { ...current, phase: next, done: finished ? [...done, finished] : done };
    });
  }, []);

  const progress = useMemo<Progress>(
    () => ({
      enter: (phase, isFailed = false) => {
        if (isGoneRef.current) throw new Stopped();
        change(phase, isFailed);
      },
      tell: (told) => setShown((current) => ({ ...current, ...told })),
    }),
    [change],
  );

  // The panel makes the voice and finds its times in one go; its step says which of them runs.
  const { step, name } = narration;
  const isRunning = shown.phase !== null;
  useEffect(() => {
    if (isRunningRef.current && step === 'timing' && currentRef.current?.phase === 'voice') change('times', false);
    // A voice made by hand: what the last draft said about it is no longer true.
    // `isRunning` is of the same render as `step`: an effect that comes late must not wipe a draft that ended meanwhile.
    if (!isRunning && step !== 'idle') setShown(NOTHING);
  }, [change, isRunning, step]);

  // With another script in the panel the messages are gone. The draft itself changes the name while it runs.
  const seenRef = useRef({ name, isRunning });
  useEffect(() => {
    const before = seenRef.current;
    seenRef.current = { name, isRunning };
    if (!isRunning && !before.isRunning && before.name !== name) setShown(NOTHING);
  }, [isRunning, name]);

  const run = useCallback(async () => {
    const pressed = optionsRef.current;
    const { text, step: panelStep } = pressed.narration;
    if (isRunningRef.current || panelStep !== 'idle' || scriptProblem(text) !== null) return;
    isRunningRef.current = true;
    setShown(NOTHING);
    let isDone = false;
    try {
      isDone = await draftAnimation(
        { text, narration: () => optionsRef.current.narration, progress },
        {
          model: pressed.model,
          onAttempt: (...attempt) => optionsRef.current.onAttempt(...attempt),
          onSaved: (...saved) => optionsRef.current.onSaved(...saved),
        },
      );
    } catch (error) {
      if (error instanceof Stopped) setShown(NOTHING);
      else progress.tell({ problem: toError(error).message });
    } finally {
      isRunningRef.current = false;
      change(null, !isDone);
    }
  }, [change, progress]);

  return { ...shown, run };
}
