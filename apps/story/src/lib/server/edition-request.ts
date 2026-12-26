import { NextResponse, type NextRequest } from 'next/server';
import { EDITION_ID } from '@/lib/story-editions';
import { EditionError } from './edition-error';

/** The variant a request names, and what a route answers when it names none that fits (SV P2). */

/** `?edition=<id>`: the id, undefined without one, null for one that is no id. */
export function editionParam(request: NextRequest): string | undefined | null {
  const id = request.nextUrl.searchParams.get('edition');
  if (id === null) return undefined;
  return EDITION_ID.test(id) ? id : null;
}

export const badEdition = (): NextResponse => NextResponse.json({ error: 'Not a variant id.' }, { status: 400 });

/** The response for an `EditionError`; `fallback` for any other error. */
export const editionFailure = (error: unknown, fallback: string): NextResponse =>
  error instanceof EditionError ? NextResponse.json({ error: error.message }, { status: error.status }) : NextResponse.json({ error: fallback }, { status: 500 });
