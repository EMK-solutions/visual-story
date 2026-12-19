import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PANEL_TYPE_NAMES } from '@visual-flow/story-core';
import { STORED_PANEL_TYPES, storedPanels, tableType } from '../panel-type-table';

/** TM P8.2: every panel of the stored spec v3 answers names its type, as the migration's table says. */

const ROOT = process.cwd();
const FILES = Object.keys(STORED_PANEL_TYPES);

async function answersWithPanels(): Promise<string[]> {
  const answers = async (dir: string) => (await readdir(path.join(ROOT, dir))).filter((name) => name.endsWith('.answer.json')).map((name) => `${dir}/${name}`);
  const all = [...(await answers('frame-areas')), ...(await answers('frame-areas/drafts')), 'frame-areas/fixtures/long-texts.json'];
  const withPanels = await Promise.all(all.map(async (file) => (storedPanels(JSON.parse(await readFile(path.join(ROOT, file), 'utf8'))).length > 0 ? file : null)));
  return withPanels.filter((file): file is string => file !== null);
}

describe('panel types in the stored v3 answers (TM P8.2)', () => {
  it('names every answer that has panels, and no other', async () => {
    expect((await answersWithPanels()).sort()).toEqual([...FILES].sort());
  });

  it.each(FILES)('%s: every panel has the type of the table', async (file) => {
    const panels = storedPanels(JSON.parse(await readFile(path.join(ROOT, file), 'utf8')));
    expect(panels.length).toBeGreaterThan(0);
    for (const panel of panels) {
      expect(PANEL_TYPE_NAMES).toContain(panel.content.type);
      expect({ name: panel.name, type: panel.content.type }).toEqual({ name: panel.name, type: tableType(file, panel) });
    }
  });
});
