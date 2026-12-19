import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { answerTextFields, assembleFreeStory, parseProject, withTextEdits } from '@visual-flow/story-core';
import type { AnswerTextField, Project } from '@visual-flow/story-core';
import { FRAME_AREA_IDS, frameAreaStory } from '@/components/frame-area-demos';
import { longTextsSource } from '@/components/lab/drift/long-texts';
import { frameAreasDir, readFrameAreaAnswer } from '@/lib/server/frame-areas';
import { layoutSourceOf } from '@/lib/measure/measured-layout';
import type { LayoutSource } from '@/lib/measure/measured-layout';

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null;

/** Every leaf of a value by its path, to see where two answers differ. */
function leaves(value: unknown, at = '', out = new Map<string, unknown>()): Map<string, unknown> {
  if (isRecord(value)) Object.entries(value).forEach(([key, item]) => leaves(item, `${at}/${key}`, out));
  else out.set(at, value);
  return out;
}

const differences = (a: unknown, b: unknown): string[] => {
  const left = leaves(a);
  const right = leaves(b);
  return [...new Set([...left.keys(), ...right.keys()])].filter((path) => left.get(path) !== right.get(path));
};

const WORDS_KEYS = ['text', 'title', 'label', 'prefix', 'suffix'] as const;
const holds = (project: Project, id: string, words: string): boolean =>
  project.story.elements.some((element) => (element.id === id || element.id.startsWith(`${id}--`)) && WORDS_KEYS.some((key) => (element.content as Json)[key] === words));
const hasStat = (project: Project, id: string, value: number): boolean =>
  project.story.elements.some((element) => (element.id === id || element.id.startsWith(`${id}--`)) && (element.content as Json).kind === 'stat' && (element.content as Json).value === value);

/** The ids a field may be drawn under: its element, and an inline child of a panel (it keeps its own id, the panel is drawn with it). */
function drawnIds(field: AnswerTextField): string[] {
  const inline = field.scope === 'element' ? [...field.key.matchAll(/\/children\/#([^/]+)/g)].map((match) => decodeURIComponent(match[1] ?? '')) : [];
  return [...field.elementIds, ...inline];
}

interface Case {
  name: string;
  answer: unknown;
  source: LayoutSource;
}

async function cases(): Promise<Case[]> {
  const out: Case[] = [];
  for (const id of FRAME_AREA_IDS) {
    const answer = await readFrameAreaAnswer(id);
    const source = layoutSourceOf(frameAreaStory(id), answer);
    if (source !== null) out.push({ name: `hand ${id}`, answer, source });
  }
  const draftsDir = path.join(frameAreasDir(), 'drafts');
  for (const file of (await readdir(draftsDir)).filter((name) => name.endsWith('.answer.json'))) {
    const id = file.split('.')[0] ?? '';
    const answer: unknown = JSON.parse(await readFile(path.join(draftsDir, file), 'utf8'));
    const galleryProject = await draftProject(id, file);
    const source = layoutSourceOf(galleryProject, answer);
    if (source !== null) out.push({ name: `draft ${file}`, answer, source });
  }
  out.push({ name: 'long texts', answer: longTextsSource().answer, source: longTextsSource() });
  return out;
}

/** The stored project of a draft: the gallery file of its pattern and model. */
async function draftProject(id: string, file: string): Promise<Project> {
  const { v3Words } = await import('@/lib/server/v3-run');
  const key = file.split('.')[1] ?? '';
  const words = await v3Words(id as (typeof FRAME_AREA_IDS)[number]);
  const galleryDir = path.join(process.cwd(), words.galleryDir ?? '');
  const name = (await readdir(galleryDir)).find((entry) => entry.startsWith(`v3-${key}-`) && entry.endsWith('.project.json'));
  return parseProject(JSON.parse(await readFile(path.join(galleryDir, name ?? ''), 'utf8')));
}

describe('the text fields of the stored answers', () => {
  it('counts the fields of the three reference stories', async () => {
    const counts = Object.fromEntries(await Promise.all((['fa-planning-board', 'fa-place-route', 'fa-launch-review'] as const).map(async (id) => [id, answerTextFields(await readFrameAreaAnswer(id)).length])));
    expect(counts).toEqual({ 'fa-planning-board': 22, 'fa-place-route': 17, 'fa-launch-review': 7 });
  });

  it('resolves every key to exactly its own place', async () => {
    for (const { name, answer } of await cases()) {
      for (const field of answerTextFields(answer)) {
        const edited = typeof field.value === 'number' ? field.value + 1 : `${field.value} edited`;
        const next = withTextEdits(answer, { [field.key]: edited });
        expect(differences(answer, next), `${name}: ${field.key}`).toHaveLength(1);
      }
    }
  });

  it('draws every edited string and number', async () => {
    for (const { name, answer, source } of await cases()) {
      const fields = answerTextFields(answer);
      const edits = Object.fromEntries(fields.map((field) => [field.key, typeof field.value === 'number' ? field.value + 1 : `${field.value} and more`]));
      const { project, faults } = assembleFreeStory(withTextEdits(answer, edits), source.segments, source.id);
      expect(project, `${name}: ${faults.join(' ')}`).not.toBeNull();
      if (project === null) continue;
      const missing = fields.filter((field: AnswerTextField) => {
        const to = edits[field.key];
        return !drawnIds(field).some((id) => (typeof to === 'number' ? hasStat(project, id, to) : holds(project, id, String(to))));
      });
      expect(missing.map((field) => field.key), name).toEqual([]);
    }
  });
});
