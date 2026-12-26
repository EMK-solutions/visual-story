import type { ReactNode } from 'react';

/** One way in or out on the page *Import or copy the script*. */
export function ToolSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2 border-t border-slate-300 pt-4">
      <h3 className="text-[15px] font-bold text-slate-900">{title}</h3>
      {children}
    </section>
  );
}
