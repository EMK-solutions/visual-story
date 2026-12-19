import { NextResponse, type NextRequest } from 'next/server';
import { devOnly } from '@/lib/server/dev-only';
import { readExample } from '@/lib/server/storyboard-examples';
import { EXAMPLE_ID } from '@/lib/storyboard-examples';

type Context = { params: Promise<{ id: string }> };

/** GET: one example with its script text. */
export async function GET(_request: NextRequest, { params }: Context) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const { id } = await params;
  if (!EXAMPLE_ID.test(id)) return NextResponse.json({ error: 'Not an example id.' }, { status: 400 });
  try {
    const example = await readExample(id);
    return example ? NextResponse.json({ example }) : NextResponse.json({ error: 'No such example.' }, { status: 404 });
  } catch {
    return NextResponse.json({ error: 'The example could not be read.' }, { status: 500 });
  }
}
