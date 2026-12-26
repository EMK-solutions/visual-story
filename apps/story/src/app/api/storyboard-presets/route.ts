import { NextResponse } from 'next/server';
import { PACE_PRESETS, STYLE_PRESETS } from '@/lib/guide-presets';
import { refusedStudio } from '@/lib/server/story-store';
import { readPartText } from '@/lib/server/mixed-guide';

// The part files may have CRLF in a Windows checkout; a textarea reports LF.
const lf = (text: string): string => text.replace(/\r\n/g, '\n');

/** GET: the style and pace presets with the text of their guide part (what the author sees under *Edit the style instructions*). */
export async function GET() {
  const blocked = await refusedStudio('read');
  if (blocked) return blocked;
  try {
    const styles = await Promise.all(STYLE_PRESETS.map(async (preset) => ({ ...preset, text: lf(await readPartText('style', preset.id)) })));
    const paces = await Promise.all(PACE_PRESETS.map(async (preset) => ({ ...preset, text: lf(await readPartText('pace', preset.id)) })));
    return NextResponse.json({ styles, paces });
  } catch {
    return NextResponse.json({ error: 'The presets could not be read.' }, { status: 500 });
  }
}
