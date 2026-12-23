'use client';

import { useEffect, useRef, useState } from 'react';
import { DEFAULT_STORYBOARD_NAME, STORYBOARD_NAME_LIMIT, type StoryboardScene } from '@/lib/storyboard-doc';
import type { StoryboardExample } from '@/lib/storyboard-examples';
import { confirmReplace, importScenes } from './import-scenes';
import type { ScenesUpdate } from './scene-list';
import { listExamples, readExample } from './studio-api';

export interface ExampleImportInput {
  scenes: StoryboardScene[];
  update: ScenesUpdate;
  name: string;
  rename: (name: string) => void;
  /** After an example was read in, with what to say about it. */
  onImported: (notices: string[]) => void;
}

const messageOf = (error: unknown, fallback: string): string => (error instanceof Error ? error.message : fallback);

/** The list of examples, asked for when the page opens; an answer that comes after it closed is dropped. */
export function useExamples() {
  const [examples, setExamples] = useState<StoryboardExample[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let isStale = false;
    listExamples().then(
      (list) => {
        if (!isStale) setExamples(list);
      },
      (reason: unknown) => {
        if (!isStale) setError(messageOf(reason, 'The examples could not be read.'));
      },
    );
    return () => {
      isStale = true;
    };
  }, [attempt]);
  const retry = () => {
    setError(null);
    setAttempt((count) => count + 1);
  };
  return { examples, error, retry };
}

/** Reads an example into scenes, asking first when it would replace some; `problems` says why it refused. */
export function useExampleImport({ scenes, update, name, rename, onImported }: ExampleImportInput) {
  const [problems, setProblems] = useState<string[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const isMounted = useRef(false);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const use = async (id: string) => {
    if (id === '' || !confirmReplace(scenes, { isNewStory: true })) return;
    setIsBusy(true);
    try {
      const example = await readExample(id);
      // The author went on to a scene meanwhile: nothing is replaced behind their back.
      if (!isMounted.current) return;
      const answer = importScenes(example.text, scenes, { isConfirmed: true, isNewStory: true });
      if (answer.kind === 'refused') return setProblems(answer.problems);
      if (answer.kind === 'cancelled') return;
      update(() => answer.scenes);
      if (name === DEFAULT_STORYBOARD_NAME) rename(example.title.slice(0, STORYBOARD_NAME_LIMIT));
      setProblems([]);
      onImported(answer.notices);
    } catch (reason) {
      setProblems([messageOf(reason, 'The example could not be read.')]);
    } finally {
      setIsBusy(false);
    }
  };
  return { problems, isBusy, use };
}
