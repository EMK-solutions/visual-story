interface SegmentedSwitchProps<Id extends string> {
  /** What is chosen, for a screen reader. */
  name: string;
  options: readonly { id: Id; label: string; hint?: string }[];
  value: Id;
  onChange: (id: Id) => void;
}

/** One choice of a few, all in sight, in the row of controls. */
export function SegmentedSwitch<Id extends string>({ name, options, value, onChange }: SegmentedSwitchProps<Id>) {
  return (
    <div role="group" aria-label={name} className="inline-flex shrink-0 overflow-hidden rounded-md border border-slate-300">
      {options.map(({ id, label, hint }) => (
        <button key={id} type="button" aria-pressed={value === id} title={hint} onClick={() => onChange(id)} className={`px-2 py-1 text-xs ${value === id ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}
