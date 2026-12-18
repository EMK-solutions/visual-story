import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Project } from '@visual-flow/story-core';
import { frameAreaStory } from '@/components/frame-area-demos';
import { layoutSourceOf } from '../measured-layout';
import type { LayoutSource } from '../measured-layout';
import { useMeasuredProject } from '../use-measured-project';

describe('useMeasuredProject on the server', () => {
  it('waits and never touches the font set', async () => {
    const stored = frameAreaStory('fa-agenda');
    const answer: unknown = JSON.parse(await readFile(path.join(process.cwd(), 'frame-areas', 'fa-agenda.answer.json'), 'utf8'));
    const source = layoutSourceOf(stored, answer);
    const fonts = { check: vi.fn(() => true), load: vi.fn(() => Promise.resolve()) };
    function Probe({ project, from }: { project: Project; from: LayoutSource | null }) {
      return createElement('span', null, useMeasuredProject(project, from, 'inter', { fonts }).status);
    }
    expect(renderToStaticMarkup(createElement(Probe, { project: stored, from: source }))).toContain('waiting');
    expect(fonts.check).not.toHaveBeenCalled();
    expect(fonts.load).not.toHaveBeenCalled();
  });
});
