import { NextResponse } from 'next/server';

/** The answer when a saved sound is there but can't be read. It must never count as "no recording". */
export function unreadableVoice(): NextResponse {
  return NextResponse.json(
    { error: 'The saved voice of this story could not be read, so nothing was changed. Another program may be using the file: close it and try again.' },
    { status: 500 },
  );
}
