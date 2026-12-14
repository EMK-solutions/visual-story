export type TimingSource = 'voice' | 'estimated';

interface TimingSwitchProps {
  source: TimingSource;
  /** Whether the recording itself can be heard, or only its times are known. */
  hasSound: boolean;
  onChange: (source: TimingSource) => void;
  /** Name of the voice that can be heard. */
  voiceLabel?: string;
}

/** Which time the story plays on: estimated from the words, or the voice's. */
export function TimingSwitch({ source, hasSound, onChange, voiceLabel = 'My voice' }: TimingSwitchProps) {
  const choices = [
    { value: 'estimated', label: 'Estimated' },
    { value: 'voice', label: hasSound ? voiceLabel : 'Voice (no sound)' },
  ] as const;
  return (
    <div role="group" aria-label="Timing" className="flex rounded-md bg-white p-0.5 text-sm">
      {choices.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          aria-pressed={source === value}
          onClick={() => onChange(value)}
          className={`rounded px-2.5 py-1 ${source === value ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
