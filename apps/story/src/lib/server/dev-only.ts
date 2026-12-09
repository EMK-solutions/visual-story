import { NextResponse } from 'next/server';

/**
 * The lab's routes read and write files in the repo and call a local model.
 * They exist on a developer's machine only; a production build answers 404.
 */
export function devOnly(): NextResponse | null {
  return process.env.NODE_ENV === 'development' ? null : NextResponse.json({ error: 'Not found' }, { status: 404 });
}
