import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { devOnly } from '@/lib/server/dev-only';
import { SCRIPT_NAME, listScripts, readScript, writeScript } from '@/lib/server/scripts-store';

/** GET: the list of scripts, or one script's text with `?name=`. */
export async function GET(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const name = request.nextUrl.searchParams.get('name');
  if (name === null) return NextResponse.json({ names: await listScripts() });
  const text = await readScript(name);
  if (text === null) return NextResponse.json({ error: 'No such script' }, { status: 404 });
  return NextResponse.json({ name, text });
}

const saveBody = z.object({
  name: z.string().regex(SCRIPT_NAME),
  text: z.string().min(2).max(200_000),
});

/** POST `{ name, text }`: save a script so it can be reopened and compared later. */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = saveBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Name must be kebab-case; text must be a script' }, { status: 400 });
  await writeScript(parsed.data.name, parsed.data.text);
  return NextResponse.json({ name: parsed.data.name });
}
