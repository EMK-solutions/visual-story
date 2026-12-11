import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { devOnly } from '@/lib/server/dev-only';
import { RUN_NAME, listRuns, listSets, writeRun } from '@/lib/server/runs-store';

/** GET: the test sets, or with `?set=` every run in that set. */
export async function GET(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const set = request.nextUrl.searchParams.get('set');
  if (set === null) return NextResponse.json({ sets: await listSets() });
  if (!RUN_NAME.test(set)) return NextResponse.json({ error: 'Invalid set name' }, { status: 400 });
  return NextResponse.json({ set, runs: await listRuns(set) });
}

const saveBody = z.object({
  set: z.string().regex(RUN_NAME),
  run: z.object({ id: z.string().regex(RUN_NAME) }).passthrough(),
});

const MAX_RUN_BYTES = 2_000_000;

/** POST `{ set, run }`: create or replace one run's file. */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = saveBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Send a kebab-case set and a run with a kebab-case id' }, { status: 400 });
  const { set, run } = parsed.data;
  if (JSON.stringify(run).length > MAX_RUN_BYTES) return NextResponse.json({ error: 'The run is too large' }, { status: 413 });
  await writeRun(set, run.id, run);
  return NextResponse.json({ set, id: run.id });
}
