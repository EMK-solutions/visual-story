'use client';

import { useRef, useState } from 'react';
import { PAGE_BUTTON } from './page-field';
import { useExampleImport, useExamples, type ExampleImportInput } from './use-example-import';

export type ExamplePickerProps = ExampleImportInput;

/** Reads one of the example scripts into scenes; an untitled storyboard takes its title. */
export function ExamplePicker(props: ExamplePickerProps) {
  const { examples, error, retry } = useExamples();
  const { problems, isBusy, use } = useExampleImport(props);
  const [picked, setPicked] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const chosen = picked ?? examples?.[0]?.id ?? '';
  const messages = error === null ? problems : [error];
  const tryAgain = () => {
    retry();
    // The button goes away; the focus stays in this section.
    box.current?.focus();
  };

  return (
    <div ref={box} tabIndex={-1} className="flex flex-col items-start gap-2 rounded outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
      {examples !== null ? (
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Example" value={chosen} onChange={(event) => setPicked(event.target.value)} className="min-h-[34px] rounded-md border border-slate-400 bg-white px-2 text-sm">
            {examples.map((example) => (
              <option key={example.id} value={example.id}>
                {example.hasScenes ? `${example.title} (with scenes)` : example.title}
              </option>
            ))}
          </select>
          <button type="button" disabled={isBusy || chosen === ''} onClick={() => void use(chosen)} className={PAGE_BUTTON}>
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
        <button type="button" onClick={tryAgain} className={PAGE_BUTTON}>
          Try again
        </button>
      )}
    </div>
  );
}
