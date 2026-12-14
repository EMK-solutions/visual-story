import type { ReactNode } from 'react';

export type StartSource = 'describe' | 'script';

const CHOICES: readonly { value: StartSource; label: string }[] = [
  { value: 'describe', label: 'Describe it' },
  { value: 'script', label: 'Use my script' },
];

interface StartPanelProps {
  source: StartSource;
  onSourceChange: (source: StartSource) => void;
  /** The brief panel, shown for `describe`. */
  describe: ReactNode;
  /** The panel for the author's own script, shown for `script`. */
  script: ReactNode;
}

/** Step 1 of the lab: start from a description, or from a script that is read aloud. */
export function StartPanel({ source, onSourceChange, describe, script }: StartPanelProps) {
  return (
    <>
      <div role="radiogroup" aria-label="Start from" className="flex gap-3 text-sm">
        {CHOICES.map((choice) => (
          <label key={choice.value} className="flex cursor-pointer items-center gap-1">
            <input type="radio" name="start-from" value={choice.value} checked={source === choice.value} onChange={() => onSourceChange(choice.value)} />
            {choice.label}
          </label>
        ))}
      </div>
      {source === 'describe' ? describe : script}
    </>
  );
}
