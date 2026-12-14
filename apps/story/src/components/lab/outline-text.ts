import { outlineBeatCounts, parseOutline } from '@visual-flow/story-core';

/** "2 sections · 6 beats", "has issues", or nothing for an empty outline. */
export function outlineMeta(text: string): string | undefined {
  if (!text.trim()) return undefined;
  const parsed = parseOutline(text);
  if (!parsed.ok) return 'has issues';
  const beats = outlineBeatCounts(parsed.outline).reduce((sum, count) => sum + count, 0);
  return `${parsed.outline.sections.length} sections · ${beats} beats`;
}

/** The outline's `# title`, or its first line. */
export function outlineTitle(text: string): string {
  return /^#\s+(.+)$/m.exec(text)?.[1] ?? text.split('\n')[0] ?? '';
}
