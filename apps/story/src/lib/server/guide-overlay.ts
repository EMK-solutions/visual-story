/**
 * A guide made of a core and an overlay (SB P3.4): the storyboard guide is `mixed/v3/core.md` with some of its
 * sections replaced by `mixed/v3/key-frames.md`, so the shared sections are written once. Pure, no Node.
 */

interface Chunk {
  /** The section's title; null for the preamble (before the first heading). */
  title: string | null;
  lines: string[];
}

/** `## <title>`, slot tokens such as `{{AUTHOR}}` allowed before it. */
const HEADING = /^(?:\{\{[A-Z_]+\}\})*## (.+)$/;
const FENCE = /^\s*```/;

/** The text cut into a preamble (only when lines stand before the first heading) and sections; throws on a heading written twice. */
function chunksOf(text: string): Chunk[] {
  const chunks: Chunk[] = [];
  const seen = new Set<string>();
  let current: Chunk | null = null;
  let isInFence = false;
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (FENCE.test(line)) isInFence = !isInFence;
    const title = isInFence ? undefined : HEADING.exec(line)?.[1]?.trim();
    if (title !== undefined) {
      if (seen.has(title)) throw new Error(`A heading appears twice: "${title}"`);
      seen.add(title);
      current = { title, lines: [line] };
      chunks.push(current);
    } else if (current === null) {
      current = { title: null, lines: [line] };
      chunks.push(current);
    } else {
      current.lines.push(line);
    }
  }
  return chunks;
}

const textOf = (chunk: Chunk): string => chunk.lines.join('\n');
const isBlank = (chunk: Chunk | undefined): boolean => chunk === undefined || textOf(chunk).trim() === '';

/** A line of an overlay section that stands for the core's own text of the section. */
const KEEP = '{{KEEP}}';

/** The overlay's text in the core's place: its own words (the core's where it says `{{KEEP}}`), followed by the blank lines that followed the core's. */
function replaced(core: Chunk, overlay: Chunk): Chunk {
  const trailing = /\s*$/.exec(textOf(core))?.[0] ?? '';
  const kept = core.lines.slice(core.title === null ? 0 : 1).join('\n').trim();
  const text = `${textOf(overlay).replace(/\s+$/, '').replace(KEEP, () => kept)}${trailing}`;
  return { title: core.title, lines: text.split('\n') };
}

/**
 * A guide made of a core and an overlay. Both are cut into a preamble (before the first heading) and sections, each from a heading
 * line to the next; a heading line is `## <title>`, slot tokens may stand before it (`{{AUTHOR}}## Checks`); lines inside ``` fences
 * are never headings. The overlay's preamble, when not blank, replaces the core's; each overlay section replaces the core section of
 * the same title, in the core's place; a line `{{KEEP}}` in it stands for the core's text of that section. Line ends become '\n'. Throws `Error('The overlay has a section the core has not: "<title>"')`
 * and `Error('A heading appears twice: "<title>"')`.
 */
export function overlayGuide(core: string, overlay: string): string {
  const coreChunks = chunksOf(core);
  const overlayChunks = chunksOf(overlay);
  const coreTitles = new Set(coreChunks.map((chunk) => chunk.title));
  const bySection = new Map<string, Chunk>();
  for (const chunk of overlayChunks) {
    if (chunk.title === null) continue;
    if (!coreTitles.has(chunk.title)) throw new Error(`The overlay has a section the core has not: "${chunk.title}"`);
    bySection.set(chunk.title, chunk);
  }
  const preamble = overlayChunks.find((chunk) => chunk.title === null);
  const merged = coreChunks.map((chunk) => {
    const own = chunk.title === null ? (isBlank(preamble) ? undefined : preamble) : bySection.get(chunk.title);
    return own === undefined ? chunk : replaced(chunk, own);
  });
  const corePreamble = coreChunks[0]?.title === null;
  const added = !corePreamble && !isBlank(preamble) && preamble ? [replaced({ title: null, lines: ['', ''] }, preamble)] : [];
  return [...added, ...merged].map(textOf).join('\n');
}
