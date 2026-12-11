import { NextResponse } from 'next/server';
import { devOnly } from '@/lib/server/dev-only';
import { providerStatus } from '@/lib/server/models';

/** GET: the model providers, whether each has a key, and their models. Keys are never sent. */
export async function GET() {
  const blocked = devOnly();
  if (blocked) return blocked;
  return NextResponse.json(await providerStatus());
}
