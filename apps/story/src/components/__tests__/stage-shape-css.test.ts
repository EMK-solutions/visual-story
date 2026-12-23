import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const CSS = readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../app/globals.css'), 'utf8').replace(/\/\*[^]*?\*\//g, '');

/** The bodies of all rules whose selector names a class last, also those in a `@variant` or `@media`. */
const rulesOf = (name: string): string[] => [...CSS.matchAll(new RegExp(`${name.replace('.', '\\.')}\\s*\\{((?:[^{}]|\\{[^{}]*\\})*)\\}`, 'g'))].map(([, body]) => body ?? '');

describe('the stylesheet of the stage', () => {
  it.each([
    ['.stage-frame', 6],
    ['.stage-canvas', 1],
    ['.review-picture', 3],
  ])('sizes %s by the shape of the story', (name, count) => {
    const rules = rulesOf(name);
    expect(rules).toHaveLength(count);
    for (const rule of rules) expect(rule).not.toMatch(/16 \/ 9|1920px|1080px/);
    expect(rules.join()).toContain('var(--stage-');
  });

  it('is 16:9 for a page that names no shape', () => {
    const [root] = rulesOf(':root');
    expect(root).toContain('--stage-ratio: 16 / 9;');
    expect(root).toContain('--stage-width: 1920px;');
    expect(root).toContain('--stage-height: 1080px;');
  });
});
