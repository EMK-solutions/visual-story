/**
 * Sets up the gallery folders of the mixed-mode trial (plan: docs/product-modules/story/plans/mixed-mode):
 * one pattern per use case of the player, `gallery/use-cases/<demo id>/`, with its words and a `pattern.json`;
 * for a use case whose v1 stays, v1 is its first version (a fixture). `mixed-run --gallery` adds the drafts. Existing files are left as they are.
 *
 *   pnpm --filter @visual-flow/story exec tsx scripts/mixed-gallery.ts
 */
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEMO_STORIES, type FixtureId } from '../src/components/demo-stories';
import { demoSegments } from './mixed-words';
import { writeNew } from './run-http';
import { USE_CASES } from '../src/components/use-case-versions';
import { listedVersions } from '../src/components/story-sections';

const GROUP_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'gallery', 'use-cases');

async function setUp(id: FixtureId, index: number): Promise<string> {
  const dir = join(GROUP_DIR, id);
  await mkdir(dir, { recursive: true });
  const words = `${demoSegments(id).join('\n\n')}\n`;
  const kept = listedVersions(id).includes('v1');
  const pattern = {
    id: `GAL-UC-${String(index + 1).padStart(2, '0')}`,
    title: DEMO_STORIES[id].label,
    group: 'Use cases (mixed mode)',
    phase: 'MX',
    useCase: id,
    about: kept ? 'v1 is the story of the player today; the other versions are mixed-mode drafts of the same words.' : 'Rebuilt: the old v1 left the player. The versions are mixed-mode drafts of its words.',
    words: 'words.narration.md',
    versions: kept ? [{ id: 'v1', label: 'v1, the player today', style: 'guided', fixture: id, source: 'storyboard spec of the KL rounds, or a voice demo' }] : [],
  };
  const wrote = [await writeNew(join(dir, 'words.narration.md'), words), await writeNew(join(dir, 'pattern.json'), `${JSON.stringify(pattern, null, 2)}\n`)];
  return `${pattern.id} ${id}: ${wrote[0] ? 'words' : 'words kept'}${wrote[1] ? ', pattern.json' : ', pattern.json kept'}`;
}

async function main(): Promise<void> {
  for (const [index, id] of USE_CASES.entries()) console.log(await setUp(id, index));
}

void main();
