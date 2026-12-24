'use client';

import { usePathname } from 'next/navigation';
import { AccountControl } from './auth/AccountControl';
import { currentPage, showsBar, SITE_AREAS } from './site-areas';

/** The bar on top of the pages without the left panel: Watch, Make and Review, each with its pages, and the account. */
export function SiteBar() {
  const pathname = usePathname() ?? '/';
  if (!showsBar(pathname)) return null;
  const current = currentPage(pathname);
  return (
    <nav aria-label="Areas" className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-slate-200 bg-white px-4 py-2 text-sm">
      {SITE_AREAS.map((area) => (
        <div key={area.label} className="flex items-center gap-2">
          <span className="text-xs font-semibold tracking-wide text-slate-400 uppercase">{area.label}</span>
          {area.pages.map((page) => (
            <a
              key={page.href}
              href={page.href}
              aria-current={current === page.href ? 'page' : undefined}
              className={`rounded px-2 py-0.5 ${current === page.href ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
            >
              {page.label}
            </a>
          ))}
        </div>
      ))}
      <div className="ml-auto min-w-0">
        <AccountControl pathname={pathname} />
      </div>
    </nav>
  );
}
