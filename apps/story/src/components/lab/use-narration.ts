'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_SPEECH_VOICE, scriptProblem, type SpeechVoice } from '@/lib/narration';
import { fetchScript, fetchScriptNames } from './lab-api';
import { narrationName, narrationView, type NarrationView } from './narration-view';
import { useSavedVoice, type SavedVoice } from './use-saved-voice';
import { speakScript, transcribeVoice } from './voice-api';

const replaceQuestion = (name: string): string =>
  `This story ("${name}") has your own recording. Replace it with a generated voice? The recording is then deleted and can't be restored.`;
const replaceScriptQuestion = (name: string): string =>
  `A script is already saved as "${name}", with other text. Replace it with this one? The saved text is then lost.`;
const LEAVE_QUESTION = 'Leave this text? It is saved when its voice is made.';

/** What became of a voice. `no-voice`: none was made, `untimed`: it is saved, but its words have no times. `stopped`: the author said No, or there was nothing to do. */
export type VoiceOutcome = { kind: 'ready' } | { kind: 'untimed'; reason: string } | { kind: 'no-voice'; reason: string } | { kind: 'stopped' };

export interface NarrationState {
  name: string | null;
  text: string;
  setText: (text: string) => void;
  speaker: SpeechVoice;
  setSpeaker: (voice: SpeechVoice) => void;
  /** Names of the saved scripts. */
  saved: string[];
  step: 'idle' | 'speaking' | 'timing';
  problem: string | null;
  voice: SavedVoice;
  view: NarrationView;
  /** The text came from the lines of a story, not from a script. */
  isFromStory: boolean;
  /** Opens a saved script, or an empty one with null. Asks first when text would be lost. */
  open: (name: string | null) => Promise<void>;
  /** Takes the lines of a story as the script, under the name of the story. */
  useLines: (name: string, lines: readonly string[]) => void;
  /** Takes over the saved script of a story that was opened. Does nothing while the text is not saved, or is being read. */
  follow: (name: string, text: string) => void;
  /** The text of the box is now saved as the script `name`, also when it was not this panel that saved it. */
  keep: (name: string, text: string) => void;
  /** Makes the voice and finds its times. With `target` under that name, which the caller has asked about already; only an own recording is still asked for. */
  makeVoice: (target?: string) => Promise<VoiceOutcome>;
  findTimes: () => Promise<VoiceOutcome>;
}

const STOPPED: VoiceOutcome = { kind: 'stopped' };

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : 'The request failed.');

/** Whether `sent` may be saved as `target`: yes when no other text is there, else the author decides. */
export async function mayReplaceScript(target: string, sent: string): Promise<boolean> {
  if (!(await fetchScriptNames('narration')).includes(target)) return true;
  const saved = await fetchScript(target, 'narration');
  return saved.trim() === sent.trim() || window.confirm(replaceScriptQuestion(target));
}

/**
 * *Use my script*: the text, its name, and the voice saved under that name.
 * The story of the lab may be the same story; then both places share its `SavedVoice`.
 */
export function useNarration(story: { name: string | null; voice: SavedVoice }): NarrationState {
  const [name, setName] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [speaker, setSpeaker] = useState<SpeechVoice>(DEFAULT_SPEECH_VOICE);
  const [saved, setSaved] = useState<string[]>([]);
  const [step, setShownStep] = useState<NarrationState['step']>('idle');
  const [problem, setProblem] = useState<string | null>(null);
  const [isFromStory, setIsFromStory] = useState(false);
  const own = useSavedVoice(name === story.name ? null : name, true);
  const isStoryVoice = name !== null && name === story.name;
  const voice = isStoryVoice ? story.voice : own;

  // What the callbacks must see at the time an answer arrives, not at the time the button was pressed.
  const nameRef = useRef<string | null>(null);
  const storyRef = useRef(story);
  const ownRef = useRef(own);
  const textRef = useRef(text);
  const stepRef = useRef(step);
  /** The text last opened, or saved with its voice; a text that differs from it would be lost. */
  const keptRef = useRef('');
  const openingRef = useRef(0);
  /** The text came from the lines of a story, so a script saved under that name has not been seen. */
  const isFromStoryRef = useRef(false);
  useEffect(() => {
    storyRef.current = story;
    ownRef.current = own;
    textRef.current = text;
  });

  /** At once for the callbacks, so that one can follow another without a render in between. */
  const setStep = useCallback((next: NarrationState['step']) => {
    stepRef.current = next;
    setShownStep(next);
  }, []);

  const changeName = useCallback((next: string | null) => {
    nameRef.current = next;
    setName(next);
  }, []);

  const markFromStory = useCallback((next: boolean) => {
    isFromStoryRef.current = next;
    setIsFromStory(next);
  }, []);

  /** Puts a text into the box that is saved, or is a copy of something that is. */
  const show = useCallback(
    (next: { name: string | null; text: string; isFromStory: boolean }) => {
      markFromStory(next.isFromStory);
      keptRef.current = next.text;
      setText(next.text);
      changeName(next.name);
    },
    [changeName, markFromStory],
  );

  /** Names that cannot be read leave the list as it is. */
  const refreshSaved = useCallback(async () => {
    try {
      setSaved(await fetchScriptNames('narration'));
    } catch {
      // The list is a help only; whatever needs the names asks for them itself.
    }
  }, []);
  useEffect(() => {
    void refreshSaved();
  }, [refreshSaved]);
  const addSaved = useCallback((added: string) => setSaved((list) => (list.includes(added) ? list : [...list, added].sort())), []);

  /** Loads again the voice of `target`, as it is held now: the story's, or the one of this panel. */
  const reloadVoice = useCallback((target: string) => {
    if (target === storyRef.current.name) storyRef.current.voice.reload();
    else if (target === nameRef.current) ownRef.current.reload();
  }, []);

  const isUnsaved = useCallback(() => textRef.current.trim() !== '' && textRef.current !== keptRef.current, []);

  const open = useCallback(
    async (next: string | null) => {
      if (isUnsaved() && !window.confirm(LEAVE_QUESTION)) return;
      const ticket = (openingRef.current += 1);
      setProblem(null);
      if (next === null) {
        show({ name: null, text: '', isFromStory: false });
        return;
      }
      try {
        const script = await fetchScript(next, 'narration');
        if (openingRef.current !== ticket) return;
        show({ name: next, text: script, isFromStory: false });
      } catch (error) {
        if (openingRef.current === ticket) setProblem(messageOf(error));
      }
    },
    [isUnsaved, show],
  );

  const follow = useCallback(
    (storyName: string, script: string) => {
      addSaved(storyName);
      if (isUnsaved() || stepRef.current !== 'idle') return;
      openingRef.current += 1;
      setProblem(null);
      show({ name: storyName, text: script, isFromStory: false });
    },
    [addSaved, isUnsaved, show],
  );

  const keep = useCallback(
    (savedName: string, script: string) => {
      openingRef.current += 1;
      markFromStory(false);
      keptRef.current = script;
      changeName(savedName);
      addSaved(savedName);
    },
    [addSaved, changeName, markFromStory],
  );

  const useLines = useCallback(
    (storyName: string, lines: readonly string[]) => {
      openingRef.current += 1;
      setProblem(null);
      show({ name: storyName, text: lines.filter((line) => line.trim() !== '').join('\n'), isFromStory: true });
    },
    [show],
  );

  /** Asks the service; a recording of the author's own is replaced only after a yes. Answers whether the voice was made. */
  const speak = useCallback(
    async (target: string, sent: string): Promise<boolean> => {
      const request = { name: target, text: sent, voice: speaker };
      let result = await speakScript({ ...request, replaceRecording: false });
      if (result === 'own-recording') {
        if (!window.confirm(replaceQuestion(target))) return false;
        result = await speakScript({ ...request, replaceRecording: true });
      }
      return result === 'made';
    },
    [speaker],
  );

  /** The name to save this text under, or null when the author wants to keep what is there. */
  const nameFor = useCallback(
    async (sent: string): Promise<string | null> => {
      let target = nameRef.current;
      if (target === null) {
        // An error ends here: without the names, the new script could take the place of another one.
        const [scripts, narrations] = await Promise.all([fetchScriptNames('script'), fetchScriptNames('narration')]);
        target = narrationName(sent, [...scripts, ...narrations]);
        changeName(target);
      }
      return isFromStoryRef.current && !(await mayReplaceScript(target, sent)) ? null : target;
    },
    [changeName],
  );

  /** Finds the times of the saved voice, and loads it again either way. */
  const timeVoice = useCallback(
    async (target: string): Promise<VoiceOutcome> => {
      setStep('timing');
      try {
        await transcribeVoice(target);
        return { kind: 'ready' };
      } catch (error) {
        const reason = messageOf(error);
        setProblem(reason);
        return { kind: 'untimed', reason };
      } finally {
        reloadVoice(target);
      }
    },
    [reloadVoice, setStep],
  );

  const makeVoice = useCallback(
    async (given?: string): Promise<VoiceOutcome> => {
      const sent = textRef.current;
      if (stepRef.current !== 'idle' || scriptProblem(sent) !== null) return STOPPED;
      // A script that is still loading must not take the place of the one that is sent.
      openingRef.current += 1;
      setProblem(null);
      setStep('speaking');
      try {
        if (given !== undefined) changeName(given);
        const target = given ?? (await nameFor(sent));
        if (target === null) return STOPPED;
        let isMade = false;
        try {
          isMade = await speak(target, sent);
        } catch (error) {
          // The saved voice may be another one now, made or changed elsewhere.
          reloadVoice(target);
          throw error;
        } finally {
          await refreshSaved();
        }
        if (!isMade) return STOPPED;
        markFromStory(false);
        keptRef.current = sent;
        return await timeVoice(target);
      } catch (error) {
        const reason = messageOf(error);
        setProblem(reason);
        return { kind: 'no-voice', reason };
      } finally {
        setStep('idle');
      }
    },
    [changeName, markFromStory, nameFor, refreshSaved, reloadVoice, setStep, speak, timeVoice],
  );

  const findTimes = useCallback(async (): Promise<VoiceOutcome> => {
    const target = nameRef.current;
    if (target === null || stepRef.current !== 'idle') return STOPPED;
    setProblem(null);
    try {
      return await timeVoice(target);
    } finally {
      setStep('idle');
    }
  }, [setStep, timeVoice]);

  return {
    name,
    text,
    setText,
    speaker,
    setSpeaker,
    saved,
    step,
    problem: problem ?? voice.problem,
    voice,
    view: narrationView(text, voice),
    isFromStory,
    open,
    useLines,
    follow,
    keep,
    makeVoice,
    findTimes,
  };
}
