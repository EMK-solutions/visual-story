'use client';

export interface CreateActionProps {
  /** Heading of the card and name of its region: `Create storyboard`. */
  title: string;
  /** What the action makes, one line under the button. */
  hint: string;
  /** About how long and how much, from `estimateLines`; or a wait or error text. */
  lines: string[];
  isPrimary?: boolean;
  isDisabled: boolean;
  onCreate: () => void;
}

/** One create action: its button, what it makes and what it costs. */
export function CreateAction({ title, hint, lines, isPrimary = false, isDisabled, onCreate }: CreateActionProps) {
  const style = isPrimary ? 'bg-slate-900 text-white hover:bg-slate-800' : 'border border-slate-300 text-slate-800 hover:bg-slate-50';
  return (
    <section aria-label={title} className="flex flex-1 flex-col gap-2 rounded-md border border-slate-200 p-4">
      <button type="button" disabled={isDisabled} onClick={onCreate} className={`rounded-md px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${style}`}>
        {title}
      </button>
      <p className="text-sm text-slate-700">{hint}</p>
      <div className="space-y-0.5 text-xs text-slate-500">
        {lines.map((line, index) => (
          <p key={index}>{line}</p>
        ))}
      </div>
    </section>
  );
}
