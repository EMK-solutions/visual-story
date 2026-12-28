import * as lucide from 'lucide-react';

const PREFIX = 'lucide:';
const { icons } = lucide;
const pascalOf = (name: string): string => name.replace(/(^|-)([a-z0-9])/g, (_match, _dash: string, char: string) => char.toUpperCase());
/** `CircleAlert` → `circle-alert`, `Grid2x2` → `grid-2x2`. */
const kebabOf = (name: string): string => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([a-zA-Z])(\d)/g, '$1-$2').toLowerCase();

/** Whether the renderer can draw `lucide:<name>`. */
export function isKnownIcon(icon: string): boolean {
  return icon.startsWith(PREFIX) && pascalOf(icon.slice(PREFIX.length)) in icons;
}

/** The name of every drawing Lucide has now, by the drawing: it exports old names (`Filter`) for the same one (`Funnel`). */
const currentNames = new Map<unknown, string>(Object.entries(icons).map(([name, icon]) => [icon, name]));

/** The name the player draws an icon by: `lucide:funnel` for the old `lucide:filter`, `lucide:user-plus` for `lucide:UserPlus`; any other name as it is. */
export function currentIconName(icon: string): string {
  if (!icon.startsWith(PREFIX) || isKnownIcon(icon)) return icon;
  const name = kebabOf(icon.slice(PREFIX.length).trim()).replace(/[_\s]+/g, '-');
  if (isKnownIcon(`${PREFIX}${name}`)) return `${PREFIX}${name}`;
  const current = currentNames.get((lucide as Record<string, unknown>)[pascalOf(name)]);
  const renamed = current === undefined ? icon : `${PREFIX}${kebabOf(current)}`;
  return isKnownIcon(renamed) ? renamed : icon;
}
