import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { compileStoryboardSpec, narrationDraftJsonSchema, parseStoryboardSpec, specDraftJsonSchema } from '@visual-flow/story-core';
import { loadScriptSpecGuide, loadSpecGuide } from './guide';

const SPECS_DIR = path.resolve(process.cwd(), 'scripts');

/** The committed specs, compiled with the engine that is loaded here. */
async function compiledSpecs(): Promise<unknown[]> {
  const names = (await readdir(SPECS_DIR)).filter((name) => name.endsWith('.spec.md')).sort();
  return Promise.all(
    names.map(async (name) => {
      const parsed = parseStoryboardSpec((await readFile(path.join(SPECS_DIR, name), 'utf8')).replace(/\r\n/g, '\n'));
      if (!parsed.ok) return [name, parsed.issues];
      const compiled = compileStoryboardSpec(parsed.spec, { id: 'spec' });
      return [name, compiled.ok ? compiled.script : compiled.issues];
    }),
  );
}

/**
 * A short hash of what a spec draft depends on: the guides, the reply schemas and the engine.
 * A dev server can keep old code in memory while the files on disk are new, so the brief
 * runner compares this with its own before it asks a paid model.
 */
export async function specFingerprint(): Promise<string> {
  const parts = [await loadSpecGuide(), specDraftJsonSchema(), await loadScriptSpecGuide(), narrationDraftJsonSchema(), await compiledSpecs()];
  return createHash('sha1').update(JSON.stringify(parts)).digest('hex').slice(0, 8);
}
