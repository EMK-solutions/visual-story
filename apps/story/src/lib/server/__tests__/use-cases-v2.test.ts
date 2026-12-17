import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { useCaseStory } from '@visual-flow/story-core';
import { readV2, v2Ids } from '../use-cases-v2';

describe('use cases v2', () => {
  it('lists the ids with a project file and reads one', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'v2-'));
    await writeFile(path.join(dir, 'kl3-06-move-on-keep-goal.project.json'), JSON.stringify(useCaseStory('kl3-06-move-on-keep-goal')));
    await writeFile(path.join(dir, 'notes.txt'), 'not a project');
    expect(await v2Ids(dir)).toEqual(['kl3-06-move-on-keep-goal']);
    expect((await readV2('kl3-06-move-on-keep-goal', dir))?.story.elements.length).toBeGreaterThan(0);
  });

  it('answers null for a missing file, a broken one and an id with a path', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'v2-'));
    await writeFile(path.join(dir, 'broken.project.json'), '{');
    expect(await readV2('missing', dir)).toBeNull();
    expect(await readV2('broken', dir)).toBeNull();
    expect(await readV2('../secret', dir)).toBeNull();
    expect(await v2Ids(path.join(dir, 'nowhere'))).toEqual([]);
  });
});
