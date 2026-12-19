/**
 * Compiles the model drafts of spec v3 (`frame-areas/drafts/<id>.<key>.answer.json`) with their words into their gallery
 * project files (`gallery/<pattern>/v3-<key>-…-<model>.project.json`), as `v3-story.test.ts` finds them, and prints the
 * faults of each (TM P8.2). The output has the format of `scripts/frame-areas.ts`.
 * Run: `pnpm --silent --filter @visual-flow/story exec tsx scripts/v3-drafts.ts [id …]` (ids as `fa-genetics`: only its drafts).
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FreeSegment } from '@visual-flow/story-core';
import { FRAME_AREA_IDS, type FrameAreaId } from '../src/components/frame-area-demos';
import { frameAreasDir } from '../src/lib/server/frame-areas';
import { isKnownIcon } from '../src/lib/server/icons';
import { v3Words } from '../src/lib/server/v3-run';
import { checkV3Answer } from '../src/lib/server/v3-story';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DRAFT_FILE = /^(fa-[a-z-]+)\.(sol|opus)\.answer\.json$/;
const DRAFT_MODELS = { sol: 'gpt-6.2-sol', opus: 'claude-opus-5-5' } as const;
type DraftKey = keyof typeof DRAFT_MODELS;

const isFrameAreaId = (id: string): id is FrameAreaId => (FRAME_AREA_IDS as readonly string[]).includes(id);
const isDraftKey = (key: string): key is DraftKey => key in DRAFT_MODELS;
const segmentsOf = (texts: readonly string[]): FreeSegment[] => texts.map((text, index) => ({ id: `s${index + 1}`, text }));

interface Draft {
  id: FrameAreaId;
  key: DraftKey;
  file: string;
}

function drafts(): Draft[] {
  return readdirSync(join(frameAreasDir(ROOT), 'drafts')).flatMap((file) => {
    const match = DRAFT_FILE.exec(file);
    const [, id = '', key = ''] = match ?? [];
    return match && isFrameAreaId(id) && isDraftKey(key) ? [{ id, key, file }] : [];
  });
}

/** Compiles one draft and writes its gallery project; the line to print. */
async function compiled({ id, key, file }: Draft): Promise<{ line: string; failed: boolean }> {
  const name = `${id}.${key}`;
  const words = await v3Words(id, ROOT);
  if (words.galleryDir === undefined) return { line: `${name}: no gallery pattern\n`, failed: true };
  const galleryDir = join(ROOT, words.galleryDir);
  const target = readdirSync(galleryDir).find((each) => each.startsWith(`v3-${key}-`) && each.endsWith(`${DRAFT_MODELS[key]}.project.json`));
  if (target === undefined) return { line: `${name}: no gallery project file in ${words.galleryDir}\n`, failed: true };
  const text = readFileSync(join(frameAreasDir(ROOT), 'drafts', file), 'utf8');
  const { project, faults } = checkV3Answer(text, segmentsOf(words.segments), 'v3-story', { scenes: words.scenes, isKnownIcon });
  if (project) writeFileSync(join(galleryDir, target), `${JSON.stringify(project, null, 2)}\n`);
  if (project && faults.length === 0) return { line: `${name}: ok\n`, failed: false };
  return { line: `${name}:${project ? '' : ' no project'}\n${faults.map((fault) => `  ${fault}\n`).join('')}`, failed: true };
}

async function main(): Promise<number> {
  const asked = process.argv.slice(2);
  const unknown = asked.filter((id) => !isFrameAreaId(id));
  if (unknown.length > 0) {
    process.stdout.write(`Unknown story: ${unknown.join(', ')}. The stories are ${FRAME_AREA_IDS.join(', ')}.\n`);
    return 1;
  }
  const chosen = drafts().filter((draft) => asked.length === 0 || asked.includes(draft.id));
  let failed = false;
  for (const draft of chosen) {
    const result = await compiled(draft);
    failed ||= result.failed;
    process.stdout.write(result.line);
  }
  return failed ? 1 : 0;
}

main().then((code) => process.exit(code));
