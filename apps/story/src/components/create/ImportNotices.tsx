'use client';

export interface ImportNoticesProps {
  notices: readonly string[];
  onHide: () => void;
}

/** What an import changed, above the scene until *Hide*. The box stays mounted on every page of the step, so that a new notice is read out. */
export function ImportNotices({ notices, onHide }: ImportNoticesProps) {
  return (
    <div aria-live="polite" className="shrink-0">
      {notices.length === 0 ? null : (
        <div className="mb-3 flex items-start gap-3 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-[13px] text-slate-700">
          <ul className="max-h-24 min-w-0 flex-1 list-disc overflow-y-auto pl-4">
            {notices.map((notice) => (
              <li key={notice}>{notice}</li>
            ))}
          </ul>
          <button type="button" onClick={onHide} className="shrink-0 underline underline-offset-[3px] hover:text-slate-900">
            Hide
          </button>
        </div>
      )}
    </div>
  );
}
