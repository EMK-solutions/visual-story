import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { isDevelopment } from './site-areas';

/** Pages that work with files of a developer's machine. A hosted site does not have them. */
export function DevelopmentPages({ children }: { children: ReactNode }): ReactNode {
  if (!isDevelopment()) notFound();
  return children;
}
