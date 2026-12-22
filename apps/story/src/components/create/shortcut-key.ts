/**
 * The letter a key stands for in a shortcut. The printed Latin letter decides, so Dvorak and AZERTY keep their own;
 * on a keyboard with another alphabet the place of the key does (`KeyN`, `KeyB`). Any other key is returned as it is.
 */
export function shortcutKey({ key, code }: { key: string; code: string }): string {
  if (/^[a-z]$/i.test(key)) return key.toLowerCase();
  const place = /^Key([A-Z])$/.exec(code)?.[1];
  return key.length === 1 && place !== undefined ? place.toLowerCase() : key;
}
