import { NextResponse } from 'next/server';
import { refusedStudio } from '@/lib/server/story-store';
import { providerStatus } from '@/lib/server/models';

/** GET: the model providers, whether each has a key, and their models. Keys are never sent. */
export async function GET() {
  const blocked = await refusedStudio('read');
  if (blocked) return blocked;
  return NextResponse.json(await providerStatus());
}
