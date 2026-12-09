import { readFile } from 'node:fs/promises';
import path from 'node:path';

/** The authoring guide in the repo docs: one source of truth for every agent. */
const GUIDE_PATH = path.resolve(process.cwd(), '../../docs/product-modules/story/script-authoring-guide.md');

/** The guide's instructions: everything after its first `---`, which ends the note for people. */
export async function loadGuide(): Promise<string> {
  const text = await readFile(GUIDE_PATH, 'utf8');
  const divider = text.search(/^---\s*$/m);
  return divider < 0 ? text : text.slice(divider).replace(/^---\s*/, '').trim();
}
