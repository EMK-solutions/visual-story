import { icons } from 'lucide-react';

/** Whether the renderer can draw `lucide:<name>`. */
export function isKnownIcon(icon: string): boolean {
  if (!icon.startsWith('lucide:')) return false;
  const pascal = icon.slice('lucide:'.length).replace(/(^|-)([a-z0-9])/g, (_m, _d: string, char: string) => char.toUpperCase());
  return pascal in icons;
}
