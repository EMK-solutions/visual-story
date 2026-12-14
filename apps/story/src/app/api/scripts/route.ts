import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { devOnly } from '@/lib/server/dev-only';
import { LAB_FILE_KINDS, SCRIPT_NAME, isLabFileKind, listScripts, readScript, writeScript, type LabFileKind } from '@/lib/server/scripts-store';

/**
 * GET: the list of names, or one file's text with `?name=`. `?kind=` picks
 * `script` (default), `outline`, `spec`, `review` or `narration`. With `optional=1`, a missing file
 * is `{ text: null }` rather than a 404.
 */
export async function GET(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const params = request.nextUrl.searchParams;
  const kindParam = params.get('kind');
  if (kindParam !== null && !isLabFileKind(kindParam)) return NextResponse.json({ error: 'Unknown kind' }, { status: 400 });
  const kind = kindParam ?? 'script';
  const name = params.get('name');
  try {
    if (name === null) return NextResponse.json({ names: await listScripts(kind) });
    return answerFile(name, kind, await readScript(name, kind), params.get('optional') === '1');
  } catch {
    return NextResponse.json({ error: 'The saved files could not be read. Another program may be using them: close it and try again.' }, { status: 500 });
  }
}

function answerFile(name: string, kind: LabFileKind, text: string | null, isOptional: boolean): NextResponse {
  if (text === null) {
    if (isOptional) return NextResponse.json({ name, text: null });
    return NextResponse.json({ error: `No such ${kind}` }, { status: 404 });
  }
  return NextResponse.json({ name, text });
}

/** Only these are JSON; an outline, a spec and a narration are text. */
const JSON_KINDS: ReadonlySet<string> = new Set(['script', 'review']);

const saveBody = z.object({
  name: z.string().regex(SCRIPT_NAME),
  kind: z.enum(LAB_FILE_KINDS).default('script'),
  text: z.string().min(2).max(200_000),
});

/** POST `{ name, text, kind? }`: save a lab file so it can be reopened and compared later. */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = saveBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Name must be kebab-case; text must not be empty' }, { status: 400 });
  const { name, kind, text } = parsed.data;
  if (JSON_KINDS.has(kind) && !isJson(text)) return NextResponse.json({ error: `A ${kind} must be JSON` }, { status: 400 });
  try {
    await writeScript(name, text, kind);
  } catch {
    return NextResponse.json({ error: `The ${kind} could not be saved. Another program may be using its file: close it and try again.` }, { status: 500 });
  }
  return NextResponse.json({ name, kind });
}

function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}
