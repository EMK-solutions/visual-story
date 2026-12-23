'use client';

import { useMemo } from 'react';
import type { Project } from '@visual-flow/story-core';
import { layoutSourceOf } from '@/lib/measure/measured-layout';
import type { LayoutSource } from '@/lib/measure/measured-layout';
import { frameAreaStory } from '../../frame-area-demos';
import { isHandAnswerId, isSpeakerId, speakerStory } from '../../speaker-demos';
import { useFrameAreaAnswer } from '../../use-frame-area-answer';
import type { FrameAreaAnswer } from '../../use-frame-area-answer';
import { fixtureSource, fixtureStored, isDriftFixture } from './long-texts';
import type { DriftStoryId } from './long-texts';

interface DriftSource {
  /** The stored layout: the story's project file, or a fixture assembled with the estimate. */
  stored: Project;
  answer: FrameAreaAnswer;
  /** What the browser lays out again; null without an answer. */
  source: LayoutSource | null;
}

function storedStory(id: DriftStoryId): Project {
  if (isDriftFixture(id)) return fixtureStored(id);
  return isSpeakerId(id) ? speakerStory(id) : frameAreaStory(id);
}

/** The stored project, the answer and the layout source of one story of the drift check; a fixture needs no request. */
export function useDriftSource(id: DriftStoryId): DriftSource {
  const fixture = isDriftFixture(id) ? id : null;
  const stored = useMemo(() => storedStory(id), [id]);
  const fetched = useFrameAreaAnswer(isHandAnswerId(id) ? id : null);
  const answer = useMemo<FrameAreaAnswer>(() => (fixture ? { status: 'ready', answer: fixtureSource(fixture).answer } : fetched), [fixture, fetched]);
  const source = useMemo(
    () => (fixture ? fixtureSource(fixture) : layoutSourceOf(stored, answer.status === 'ready' ? answer.answer : undefined)),
    [fixture, stored, answer],
  );
  return { stored, answer, source };
}
