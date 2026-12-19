/**
 * Writes `type` into every panel of the stored spec v3 answers (TM P8.2): the hand answers (`frame-areas/*.answer.json`),
 * the drafts (`frame-areas/drafts/*.answer.json`) and the long-text fixture (`frame-areas/fixtures/long-texts.json`), from
 * the table in `src/lib/server/panel-type-table.ts`. A type already written is never overwritten. It fails, naming the
 * panel, when an answer has a panel the table does not name. The line `"type": "<type>",` goes right after `"kind": "panel",`,
 * so the files keep their own layout (2 spaces, a final newline, numbers as written).
 * Run: `pnpm --silent --filter @visual-flow/story exec tsx scripts/panel-types.ts`.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PanelType } from '@visual-flow/story-core';
import { storedPanels, tableType } from '../src/lib/server/panel-type-table';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const KIND_PANEL = /"kind":\s*"panel"/g;

function answerFiles(): string[] {
  const answers = (dir: string) => readdirSync(join(ROOT, dir)).filter((name) => name.endsWith('.answer.json')).map((name) => `${dir}/${name}`);
  return [...answers('frame-areas'), ...answers('frame-areas/drafts'), 'frame-areas/fixtures/long-texts.json'];
}

/** The text with `type` written after the `index`-th `"kind": "panel"`: on a line of its own when the kind has one, else beside it. */
function withType(text: string, index: number, type: PanelType): string {
  const matches = [...text.matchAll(KIND_PANEL)];
  const match = matches[index];
  if (match?.index === undefined) throw new Error(`no "kind": "panel" number ${index + 1}`);
  const start = text.lastIndexOf('\n', match.index) + 1;
  const end = text.indexOf('\n', match.index);
  const line = text.slice(start, end === -1 ? undefined : end).replace(/\r$/, '');
  const own = /^(\s*)"kind":\s*"panel",$/.exec(line);
  if (own) {
    const eol = text.slice(end - 1, end) === '\r' ? '\r\n' : '\n';
    return `${text.slice(0, end + 1)}${own[1]}"type": "${type}",${eol}${text.slice(end + 1)}`;
  }
  const after = match.index + match[0].length;
  return `${text.slice(0, after)}, "type": "${type}"${text.slice(after)}`;
}

function typed(path: string): { text: string; written: number } | string {
  const text = readFileSync(join(ROOT, path), 'utf8');
  const panels = storedPanels(JSON.parse(text));
  if ([...text.matchAll(KIND_PANEL)].length !== panels.length) return `${path}: the panels in its text and in its JSON differ.`;
  let next = text;
  let written = 0;
  // From the last panel to the first, so the places of the earlier ones do not move.
  for (let index = panels.length - 1; index >= 0; index -= 1) {
    const panel = panels[index];
    if (!panel || panel.content.type !== undefined) continue;
    const type = tableType(path, panel);
    if (type === undefined) return `${path}: panel ${panel.owner === 'templates' ? 'template' : 'element'} "${panel.name}" is not in the table.`;
    next = withType(next, index, type);
    written += 1;
  }
  return { text: next, written };
}

function main(): number {
  const results = answerFiles().map((path) => ({ path, result: typed(path) }));
  const failed = results.flatMap(({ result }) => (typeof result === 'string' ? [result] : []));
  if (failed.length > 0) {
    process.stdout.write(`${failed.join('\n')}\nNothing written.\n`);
    return 1;
  }
  for (const { path, result } of results) {
    if (typeof result === 'string' || result.written === 0) continue;
    writeFileSync(join(ROOT, path), result.text);
    process.stdout.write(`${path}: ${result.written} panel${result.written === 1 ? '' : 's'} typed\n`);
  }
  return 0;
}

process.exit(main());
