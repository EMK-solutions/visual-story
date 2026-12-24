'use client';

import { useEffect, useState } from 'react';
import { MAX_VOICE_SECONDS } from '@/lib/wav';
import { IDLE_VIEW, RecorderControl, type RecorderView } from './recorder-control';
import type { RecordedSound } from './recording';

export type { RecorderState } from './recorder-control';

export interface Recorder extends RecorderView, Pick<RecorderControl, 'start' | 'stop' | 'clearProblem' | 'prepareFile' | 'dropFile'> {}

/**
 * Records from the microphone. Leaving the page, or a clean-up that React runs in
 * development, cancels any session at once, also one that is still waiting for
 * the browser's permission when it arrives. At `maxSeconds` the recording stops and is handed on.
 * `fileMessage`: what is said when no sound could be made of a recording and its file is kept; for a page that offers the file.
 */
export function useRecorder(onRecorded: (sound: RecordedSound) => void, maxSeconds = MAX_VOICE_SECONDS, fileMessage?: string): Recorder {
  const [view, setView] = useState<RecorderView>(IDLE_VIEW);
  const [control] = useState(() => new RecorderControl({ onRecorded, maxSeconds, fileMessage }, (change) => setView((before) => ({ ...before, ...change }))));
  useEffect(() => {
    control.options = { onRecorded, maxSeconds, fileMessage };
  }, [control, onRecorded, maxSeconds, fileMessage]);
  useEffect(() => control.leave, [control]);
  const { start, stop, clearProblem, prepareFile, dropFile } = control;
  return { ...view, start, stop, clearProblem, prepareFile, dropFile };
}
