import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { expect, it } from 'vitest';

const APP = path.resolve(__dirname, '../../../../package.json');
const resolveFrom = (from: string, name: string): string => realpathSync(createRequire(from).resolve(name));

/** With two copies the sign-in forms find no texts, or React refuses their hooks. */
it.each(['react', 'use-intl', '@supabase/supabase-js'])('the app and @emk/auth share one %s', (name) => {
  expect(resolveFrom(resolveFrom(APP, '@emk/auth/package.json'), name)).toBe(resolveFrom(APP, name));
});
