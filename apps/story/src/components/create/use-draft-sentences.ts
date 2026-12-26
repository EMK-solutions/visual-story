'use client';

import { useCallback, useMemo, useRef } from 'react';
import type { Transcript } from '@visual-flow/story-core';
import { isUsed, recordingSentences, type DraftSentence, type SceneDraft } from '@/lib/scene-draft';
import type { Recording, VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { ownRecordings, recordingUse } from './recording-words';

/** An own recording on the page *Scenes from recordings*. */
export interface DraftRecording {
  recording: Recording;
  /** [] without words, and with nothing but sounds such as "um". */
  sentences: readonly DraftSentence[];
  /** Its sentences are in the scenes of the page. */
  isTicked: boolean;
}

export interface DraftSentences {
  /** All own recordings, in their order. */
  recordings: readonly DraftRecording[];
  /** Of the ticked ones, one after the other. The same array until a recording, its place or its tick changes. */
  sentences: readonly DraftSentence[];
}

interface CutRecording {
  transcript: Transcript;
  size: number;
  sentences: readonly DraftSentence[];
}

/**
 * The sentences of a recording, cut once. The voice is read again after every change, with new objects for the same
 * words; the words of a recording never change once they are there, so their length tells whether they are the same.
 */
function useCutRecordings(): (id: string, transcript: Transcript) => readonly DraftSentence[] {
  const cut = useRef(new Map<string, CutRecording>());
  return useCallback((id, transcript) => {
    const before = cut.current.get(id);
    if (before?.transcript === transcript) return before.sentences;
    const size = JSON.stringify(transcript).length;
    const sentences = before?.size === size ? before.sentences : recordingSentences(id, transcript);
    cut.current.set(id, { transcript, size, sentences });
    return sentences;
  }, []);
}

const NO_SENTENCES: readonly DraftSentence[] = [];

/** The author's own recordings with their sentences, and which of them the scenes are made of. */
export function useDraftSentences(view: VoiceView | null, scenes: readonly StoryboardScene[], { ticks }: Pick<SceneDraft, 'ticks'>): DraftSentences {
  const cutRecording = useCutRecordings();
  return useMemo(() => {
    if (view === null) return { recordings: [], sentences: NO_SENTENCES };
    const { voice, transcripts } = view;
    const recordings = ownRecordings(voice).map((recording): DraftRecording => {
      const { id } = recording;
      const sentences = Object.hasOwn(transcripts, id) ? cutRecording(id, transcripts[id]) : NO_SENTENCES;
      const { plays, keeps } = recordingUse(voice, scenes, id);
      return { recording, sentences, isTicked: sentences.length > 0 && isUsed({ ticks }, id, plays.length + keeps.length > 0) };
    });
    return { recordings, sentences: recordings.flatMap(({ sentences, isTicked }) => (isTicked ? sentences : NO_SENTENCES)) };
  }, [view, scenes, ticks, cutRecording]);
}
