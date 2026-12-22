'use client';

import { useEffect, useRef, useState } from 'react';
import { DEFAULT_STORYBOARD_NAME, STORYBOARD_NAME_LIMIT, type StoryboardScene } from '@/lib/storyboard-doc';
import type { StoryboardExample } from '@/lib/storyboard-examples';
import { confirmReplace, importScenes } from './import-scenes';
import { PAGE_BUTTON } from './page-field';
import type { ScenesUpdate } from './scene-list';
import { listExamples, readExample } from './studio-api';

export interface ExamplePickerProps {
  scenes: StoryboardScene[];
  update: ScenesUpdate;
  name: string;
  rename: (name: string) => void;
  /** After an example was read in, with what to say about it. */
  onImported: (notices: string[]) => void;
}

const messageOf = (error: unknown, fallback: string): string => (error instanceof Error ? error.message : fallback);

/** The list of examples, asked for when the page opens; an answer that comes after it closed is dropped. */
function useExamples() {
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

/** Whether the component is still on the page, for answers that come late. */
function useIsMounted() {
  const isMounted = useRef(false);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);
  return isMounted;
}

/** Reads one of the example scripts into scenes; an untitled storyboard takes its title. */
export function ExamplePicker({ scenes, update, name, rename, onImported }: ExamplePickerProps) {
  const { examples, error, retry } = useExamples();
  const [picked, setPicked] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const isMounted = useIsMounted();
  const box = useRef<HTMLDivElement>(null);
  const chosen = picked ?? examples?.[0]?.id ?? '';
  const messages = error === null ? problems : [error];

  const use = async () => {
    if (chosen === '') return;
    if (!confirmReplace(scenes)) return;
    setIsBusy(true);
    try {
      const example = await readExample(chosen);
      // The author went on to a scene meanwhile: nothing is replaced behind their back.
      if (!isMounted.current) return;
      const answer = importScenes(example.text, scenes, { isConfirmed: true });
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

  return (
    <div ref={box} tabIndex={-1} className="flex flex-col items-start gap-2 outline-none">
      {examples !== null ? (
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Example" value={chosen} onChange={(event) => setPicked(event.target.value)} className="min-h-[34px] rounded-md border border-slate-400 bg-white px-2 text-sm">
            {examples.map((example) => (
              <option key={example.id} value={example.id}>
                {example.hasScenes ? `${example.title} (with scenes)` : example.title}
              </option>
            ))}
          </select>
          <button type="button" disabled={isBusy || chosen === ''} onClick={use} className={PAGE_BUTTON}>
            Use this example
          </button>
        </div>
      ) : error === null ? (
        <p className="text-sm text-slate-600">Loading the examples…</p>
      ) : null}
      {messages.length > 0 ? (
        <ul role="alert" className="list-disc pl-5 text-sm text-red-700">
          {messages.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      ) : null}
      {error === null ? null : (
        <button
          type="button"
          onClick={() => {
            retry();
            // The button goes away; the focus stays in this section.
            box.current?.focus();
          }}
          className={PAGE_BUTTON}
        >
          Try again
        </button>
      )}
    </div>
  );
}
