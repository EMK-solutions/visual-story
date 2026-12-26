'use client';

import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { StoryVoiceState } from './use-story-voice';

export interface RecordingMoves {
  /** Why the last move did not work. */
  message: string | null;
  move(index: number, delta: -1 | 1): void;
}

/** The recording that was moved, by its button, gets the focus back: the browser takes it away when a row changes its place. */
function focusMoved(box: HTMLElement | null, recordingId: string, delta: -1 | 1): void {
  const row = [...(box?.querySelectorAll<HTMLElement>('[data-recording]') ?? [])].find(({ dataset }) => dataset.recording === recordingId);
  const focused = document.activeElement;
  // The author may have gone on meanwhile.
  if (row === undefined || !(focused === null || focused === document.body || focused === box || row.contains(focused))) return;
  const button = (of: number) => row.querySelector<HTMLElement>(`[data-move="${of}"]`);
  // At an end of the list one of the two is gone.
  (button(delta) ?? button(-delta))?.focus();
}

/** Moves own recordings, one after the other. `box`: the part of the page with the rows; it can have the focus. */
export function useRecordingMoves(ids: readonly string[], orderRecordings: StoryVoiceState['orderRecordings'], box: RefObject<HTMLElement | null>): RecordingMoves {
  const [message, setMessage] = useState<string | null>(null);
  const [moved, setMoved] = useState<{ recordingId: string; delta: -1 | 1 } | null>(null);
  const isUnderWay = useRef(false);

  useLayoutEffect(() => {
    if (moved !== null) focusMoved(box.current, moved.recordingId, moved.delta);
  }, [moved, box]);

  const move = async (index: number, delta: -1 | 1): Promise<void> => {
    const to = index + delta;
    // A press before the new order is on the page would move from the old one.
    if (isUnderWay.current || to < 0 || to >= ids.length) return;
    isUnderWay.current = true;
    setMessage(null);
    const order = [...ids];
    [order[index], order[to]] = [order[to], order[index]];
    try {
      await orderRecordings(order);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The recording could not be moved.');
    } finally {
      isUnderWay.current = false;
      setMoved({ recordingId: ids[index], delta });
    }
  };
  return { message, move: (index, delta) => void move(index, delta) };
}
