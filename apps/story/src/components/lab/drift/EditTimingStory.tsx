'use client';

import { useEffect, useMemo, useRef } from 'react';
import { estimateMeasurer } from '@visual-flow/story-core';
import type { FontId } from '@visual-flow/story-core';
import { timeEdits } from '@/lib/measure/edit-timing';
import type { EditTimes } from '@/lib/measure/edit-timing';
import { answerText, layoutSourceOf } from '@/lib/measure/measured-layout';
import { useTextMeasurer } from '@/lib/measure/use-text-measurer';
import { frameAreaStory, FRAME_AREA_STORIES } from '../../frame-area-demos';
import type { FrameAreaId } from '../../frame-area-demos';
import { useFrameAreaAnswer } from '../../use-frame-area-answer';

interface Props {
  id: FrameAreaId;
  font: FontId;
  onDone: (times: EditTimes) => void;
  onError: (message: string) => void;
}

/** Times the layout of text edits of one reference story once its faces are loaded; draws nothing. */
export function EditTimingStory({ id, font, onDone, onError }: Props) {
  const stored = useMemo(() => frameAreaStory(id), [id]);
  const answer = useFrameAreaAnswer(id);
  const source = useMemo(() => layoutSourceOf(stored, answer.status === 'ready' ? answer.answer : undefined), [stored, answer]);
  const measurer = useTextMeasurer(font, source === null ? '' : answerText(source.answer), source === null ? { fonts: null } : undefined);
  const hasRun = useRef(false);
  const callbacks = useRef({ onDone, onError });
  useEffect(() => {
    callbacks.current = { onDone, onError };
  }, [onDone, onError]);
  const label = FRAME_AREA_STORIES[id].label;

  useEffect(() => {
    if (hasRun.current) return;
    if (answer.status === 'failed') {
      hasRun.current = true;
      callbacks.current.onError(`The answer of ${label} could not be loaded.`);
      return;
    }
    if (source === null || measurer === estimateMeasurer) return;
    // After a timeout, so the page paints the status first; the guard is inside it, so a strict-mode effect run that is cleaned up does not use it.
    const handle = setTimeout(() => {
      if (hasRun.current) return;
      hasRun.current = true;
      try {
        callbacks.current.onDone(timeEdits(source, stored, measurer, font, label));
      } catch (caught) {
        callbacks.current.onError(caught instanceof Error ? caught.message : String(caught));
      }
    }, 0);
    return () => clearTimeout(handle);
  }, [answer.status, source, measurer, stored, font, label]);

  return null;
}
