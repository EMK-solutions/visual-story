import { NextResponse } from 'next/server';
import { v2Ids } from '@/lib/server/use-cases-v2';

/** GET: the demo ids that have a mixed-mode v2. */
export async function GET() {
  return NextResponse.json({ ids: await v2Ids() });
}
