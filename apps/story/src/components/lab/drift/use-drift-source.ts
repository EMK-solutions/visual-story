'use client';

import { useMemo } from 'react';
import type { Project } from '@visual-flow/story-core';
import { layoutSourceOf } from '@/lib/measure/measured-layout';
import type { LayoutSource } from '@/lib/measure/measured-layout';
import { frameAreaStory, isFrameAreaId } from '../../frame-area-demos';
import { useFrameAreaAnswer } from '../../use-frame-area-answer';
import type { FrameAreaAnswer } from '../../use-frame-area-answer';
import { LONG_TEXTS_ID, longTextsSource, longTextsStored } from './long-texts';
import type { DriftStoryId } from './long-texts';

interface DriftSource {
  /** The stored layout: the story's project file, or the fixture assembled with the estimate. */
  stored: Project;
  answer: FrameAreaAnswer;
  /** What the browser lays out again; null without an answer. */
  source: LayoutSource | null;
}

/** The stored project, the answer and the layout source of one story of the drift check; the fixture needs no request. */
export function useDriftSource(id: DriftStoryId): DriftSource {
  const isFixture = id === LONG_TEXTS_ID;
  const stored = useMemo(() => (id === LONG_TEXTS_ID ? longTextsStored() : frameAreaStory(id)), [id]);
  const fetched = useFrameAreaAnswer(isFrameAreaId(id) ? id : null);
  const answer = useMemo<FrameAreaAnswer>(() => (isFixture ? { status: 'ready', answer: longTextsSource().answer } : fetched), [isFixture, fetched]);
  const source = useMemo(
    () => (isFixture ? longTextsSource() : layoutSourceOf(stored, answer.status === 'ready' ? answer.answer : undefined)),
    [isFixture, stored, answer],
  );
  return { stored, answer, source };
}
