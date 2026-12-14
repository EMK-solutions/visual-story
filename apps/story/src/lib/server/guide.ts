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

/** The part of the spec guide for a script the author wrote. It is the last one. */
const SCRIPT_SECTION = '## Pictures for a given script';
/** Its `say` lines are words, which a given script has numbers for. */
const BRIEF_EXAMPLE = '## A full example';
/** What *Output* says in another way for a given script. */
const SCRIPT_OUTPUT: ReadonlyArray<readonly [brief: string, script: string]> = [
  ['"scenes": [{                  // 1 to 3', '"scenes": [{                  // 1 to 6'],
  // The title of the example in that part: the one for a brief is close to a script that people may try.
  ['"title": [{ "label": "AI Media Library", "icon": "layers"', '"title": [{ "label": "New office in May", "icon": "building-2"'],
  ['"say": ["One spoken sentence."] // see Say lines', '"say": [[1], [2, 3]]        // segment numbers, see Pictures for a given script'],
];

/** Where a heading of the spec guide starts. It throws when there is none, so an edit of the guide can't break a cut unseen. */
function headingAt(guide: string, heading: string): number {
  const at = guide.search(new RegExp(`^${heading}\\s*$`, 'm'));
  if (at < 0) throw new Error(`The storyboard spec guide has no heading "${heading}"`);
  return at;
}

/** Where the part for a given script starts. What stands after it would be missing for a brief. */
function scriptSectionAt(guide: string): number {
  const at = headingAt(guide, SCRIPT_SECTION);
  if (/^## /m.test(guide.slice(at + SCRIPT_SECTION.length))) throw new Error(`"${SCRIPT_SECTION}" must be the last part of the storyboard spec guide`);
  return at;
}

/** The spec guide without the part for a given script. */
export const briefGuideOf = (text: string): string => text.slice(0, scriptSectionAt(text)).trimEnd();

/** The spec guide for a given script: without the example of a brief, and with segment numbers in *Output*. */
export function scriptGuideOf(text: string): string {
  const [section, example] = [scriptSectionAt(text), headingAt(text, BRIEF_EXAMPLE)];
  return SCRIPT_OUTPUT.reduce((guide, [brief, script]) => {
    if (!guide.includes(brief)) throw new Error(`The storyboard spec guide has no line with ${brief}`);
    return guide.replace(brief, script);
  }, `${text.slice(0, example).trimEnd()}\n\n${text.slice(section)}`);
}

/**
 * The storyboard spec guide, or the part of it that `partOf` takes. `{{LAYOUTS}}` gets the layout
 * catalogue from code, `{{VIA}}` the camera moves and `{{ICONS}}` the preferred icon names.
 */
async function filledSpecGuide(partOf: (text: string) => string): Promise<string> {
  const [spec, script] = await Promise.all([readFile(SPEC_GUIDE_PATH, 'utf8'), readFile(SCRIPT_GUIDE_PATH, 'utf8')]);
  return partOf(instructions(spec)).replace('{{LAYOUTS}}', layoutCatalogueText()).replace('{{VIA}}', viaTableText()).replace('{{ICONS}}', preferredIcons(script));
}

/** The system prompt for brief → spec. */
export const loadSpecGuide = (): Promise<string> => filledSpecGuide(briefGuideOf);

/** The system prompt for a script the author wrote → spec, and for its revisions. */
export const loadScriptSpecGuide = (): Promise<string> => filledSpecGuide(scriptGuideOf);

/** The paragraph after "Prefer these names:" in the script guide. */
export function preferredIcons(scriptGuide: string): string {
  const match = /Prefer these names:\s*\n\s*\n([^\n]+)/.exec(scriptGuide);
  return match?.[1]?.trim() ?? '';
}

/** A short content hash of a guide, so logged runs can be grouped by the instructions they used. */
export function guideVersion(guide: string): string {
  return createHash('sha1').update(guide).digest('hex').slice(0, 8);
}
