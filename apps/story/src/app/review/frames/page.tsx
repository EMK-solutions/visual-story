import type { Metadata } from 'next';
import { KeyFramesPage } from '@/components/review/KeyFramesPage';

export const metadata: Metadata = { title: 'Key frames' };

/** Every key snapshot of the stories we keep, grouped and filterable, to mark best, good, fix or bad. */
export default function KeyFramesRoute() {
  return <KeyFramesPage />;
}
