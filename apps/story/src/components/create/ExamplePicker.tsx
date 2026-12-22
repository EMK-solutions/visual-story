'use client';

import { useState } from 'react';
import { DEFAULT_STORYBOARD_NAME, STORYBOARD_NAME_LIMIT, type StoryboardScene } from '@/lib/storyboard-doc';
import type { StoryboardExample } from '@/lib/storyboard-examples';
import { confirmReplace, importScenes } from './import-scenes';
import type { ScenesUpdate } from './scene-list';
import { listExamples, readExample } from './studio-api';

export interface ExamplePickerProps {
  scenes: StoryboardScene[];
  update: ScenesUpdate;
  name: string;
  rename: (name: string) => void;
  /** Said under the toolbar after an import. */
  onNotices: (notices: string[]) => void;
}

const BUTTON = 'rounded-md border border-slate-300 px-3 py-1 text-sm disabled:opacity-40';

export function ExamplePicker({ scenes, update, name, rename, onNotices }: ExamplePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [examples, setExamples] = useState<StoryboardExample[] | null>(null);
  const [chosen, setChosen] = useState('');
  const [messages, setMessages] = useState<string[]>([]);
  const [isBusy, setIsBusy] = useState(false);

  const toggle = async () => {
    const next = !isOpen;
    setIsOpen(next);
    if (next) setMessages([]);
    if (!next || examples !== null) return;
    try {
      const list = await listExamples();
      setExamples(list);
      setChosen(list[0]?.id ?? '');
    } catch (error) {
      setMessages([error instanceof Error ? error.message : 'The examples could not be read.']);
    }
  };

  const use = async () => {
    if (chosen === '') return;
    if (!confirmReplace(scenes)) return;
    setIsBusy(true);
    try {
      const example = await readExample(chosen);
      const answer = importScenes(example.text, scenes, { isConfirmed: true });
      if (answer.kind === 'refused') return setMessages(answer.problems);
      if (answer.kind === 'cancelled') return;
      update(() => answer.scenes);
      if (name === DEFAULT_STORYBOARD_NAME) rename(example.title.slice(0, STORYBOARD_NAME_LIMIT));
      onNotices(answer.notices);
      setMessages([]);
      setIsOpen(false);
    } catch (error) {
      setMessages([error instanceof Error ? error.message : 'The example could not be read.']);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <button type="button" aria-expanded={isOpen} onClick={toggle} className={BUTTON}>
        Start from an example
      </button>
      {isOpen ? (
        <div className="flex flex-col gap-2 self-stretch rounded-md border border-slate-200 p-3">
          {examples !== null ? (
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Example" value={chosen} onChange={(event) => setChosen(event.target.value)} className="rounded-md border border-slate-300 px-2 py-1 text-sm">
                {examples.map((example) => (
                  <option key={example.id} value={example.id}>
                    {example.hasScenes ? `${example.title} (with scenes)` : example.title}
                  </option>
                ))}
              </select>
              <button type="button" disabled={isBusy || chosen === ''} onClick={use} className={BUTTON}>
                Use this example
              </button>
            </div>
          ) : messages.length === 0 ? (
            <p className="text-xs text-slate-500">Loading the examples…</p>
          ) : null}
          {messages.length > 0 ? (
            <ul role="alert" className="list-disc pl-5 text-xs text-red-700">
              {messages.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
