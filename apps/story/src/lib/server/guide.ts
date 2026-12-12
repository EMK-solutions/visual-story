import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { layoutCatalogueText, viaTableText } from '@visual-flow/story-core';

/** The authoring guides in the repo docs: one source of truth for every agent. */
const DOCS_DIR = path.resolve(process.cwd(), '../../docs/product-modules/story');
const SCRIPT_GUIDE_PATH = path.join(DOCS_DIR, 'script-authoring-guide.md');
const OUTLINE_GUIDE_PATH = path.join(DOCS_DIR, 'outline-authoring-guide.md');
const SPEC_GUIDE_PATH = path.join(DOCS_DIR, 'storyboard-spec-guide.md');

/** A guide's instructions: everything after its first `---`, which ends the note for people. */
function instructions(text: string): string {
  const divider = text.search(/^---\s*$/m);
  return divider < 0 ? text : text.slice(divider).replace(/^---\s*/, '').trim();
}

/** The script authoring guide, the system prompt for outline or intent → script. */
export async function loadGuide(): Promise<string> {
  return instructions(await readFile(SCRIPT_GUIDE_PATH, 'utf8'));
}

/**
 * The outline authoring guide, the system prompt for brief → outline. Its
 * `{{ICONS}}` gets the script guide's preferred icon names, so both agents
 * share one list.
 */
export async function loadOutlineGuide(): Promise<string> {
  const [outline, script] = await Promise.all([readFile(OUTLINE_GUIDE_PATH, 'utf8'), readFile(SCRIPT_GUIDE_PATH, 'utf8')]);
  return instructions(outline).replace('{{ICONS}}', preferredIcons(script));
}

/**
 * The storyboard spec guide, the system prompt for brief → spec. `{{LAYOUTS}}`
 * gets the layout catalogue from code, `{{VIA}}` the camera moves and `{{ICONS}}` the preferred icon names.
 */
export async function loadSpecGuide(): Promise<string> {
  const [spec, script] = await Promise.all([readFile(SPEC_GUIDE_PATH, 'utf8'), readFile(SCRIPT_GUIDE_PATH, 'utf8')]);
  return instructions(spec).replace('{{LAYOUTS}}', layoutCatalogueText()).replace('{{VIA}}', viaTableText()).replace('{{ICONS}}', preferredIcons(script));
}

/** The paragraph after "Prefer these names:" in the script guide. */
export function preferredIcons(scriptGuide: string): string {
  const match = /Prefer these names:\s*\n\s*\n([^\n]+)/.exec(scriptGuide);
  return match?.[1]?.trim() ?? '';
}

/** A short content hash of a guide, so logged runs can be grouped by the instructions they used. */
export function guideVersion(guide: string): string {
  return createHash('sha1').update(guide).digest('hex').slice(0, 8);
}
