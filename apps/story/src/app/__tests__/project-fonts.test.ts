import { FONT_CATALOGUE, FONT_IDS } from '@visual-flow/story-core';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const read = (location: URL | string): string => readFileSync(typeof location === 'string' ? location : fileURLToPath(location), 'utf8');
const fonts = FONT_IDS.map((id) => FONT_CATALOGUE[id]);
const dependencies: Record<string, string> = JSON.parse(read(new URL('../../../package.json', import.meta.url))).dependencies;
const imported = [...read(new URL('../project-fonts.ts', import.meta.url)).matchAll(/import '(@fontsource-variable\/[a-z0-9-]+)';/g)].map((each) => each[1]);

describe('the project fonts of the player', () => {
  it('are imported once each, and only the catalogue ones', () => {
    expect([...imported].sort()).toEqual(fonts.map((font) => font.package).sort());
  });

  it('are pinned to exact versions', () => {
    for (const { package: name } of fonts) expect([name, dependencies[name]]).toEqual([name, expect.stringMatching(/^\d+\.\d+\.\d+$/)]);
  });

  it.each(fonts)('$id: the package declares what the catalogue says', ({ id, family, weights, scripts, package: name }) => {
    const css = read(require.resolve(`${name}/index.css`));
    expect(css).toContain(`font-family: '${family}'`);
    expect(css).toContain(`font-weight: ${weights.min} ${weights.max}`);
    expect(css).toContain('font-display: swap');
    for (const script of scripts) expect([script, css.includes(`/* ${id}-${script}-wght-normal */`)]).toEqual([script, true]);
  });
});

describe('slanted letters', () => {
  const source = read(new URL('../project-fonts.ts', import.meta.url));

  it.each(fonts.filter(({ id }) => id !== 'manrope'))('$id brings its own', ({ family, package: name }) => {
    expect(source).toContain(`import '${name}/wght-italic.css';`);
    const css = read(require.resolve(`${name}/wght-italic.css`));
    expect(css).toContain(`font-family: '${family}'`);
    expect(css).toContain('font-style: italic');
  });
});
