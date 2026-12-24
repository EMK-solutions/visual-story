// @vitest-environment node
import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { expect, it } from 'vitest';

const APP = path.resolve(__dirname, '../../../../package.json');
const resolveFrom = (from: string, name: string): string => realpathSync(createRequire(from).resolve(name));
const AUTH = resolveFrom(APP, '@emk/auth/package.json');

/** With two copies the sign-in forms find no texts, or React refuses their hooks. */
it.each([
  ['react', APP],
  ['@supabase/supabase-js', APP],
  ['use-intl', resolveFrom(APP, 'next-intl')],
])('the app and @emk/auth share one %s', (name, from) => {
  expect(resolveFrom(AUTH, name)).toBe(resolveFrom(from, name));
});
