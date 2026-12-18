import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { useCaseStory } from '@visual-flow/story-core';
import { applyFrameMarkChange, readFrameMarks, writeFrameMarks } from '../frame-marks';
import { galleryRoot } from '../gallery-marks';
import { framesOf, frameSources, versionOrigin } from '../key-frames';

describe('framesOf', () => {
  it('gives each key snapshot once, with labels, a stop time and a hash that follows the picture', () => {
    const project = useCaseStory('kl5-02-timeline-history');
    const frames = framesOf('demo:kl5-02-timeline-history', project);
    expect(frames.length).toBeGreaterThan(0);
    expect(new Set(frames.map((frame) => frame.snapshotId)).size).toBe(frames.length);
    const first = frames[0];
    if (!first) throw new Error('no frame');
    expect(first.id).toBe(`demo:kl5-02-timeline-history#${first.snapshotId}#${first.hash}`);
    expect(first.role).toBe('opening');
    const times = frames.map((frame) => frame.timeSeconds);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    const moved = { ...project, story: { ...project.story, snapshots: project.story.snapshots.map((snapshot) => (snapshot.id === first.snapshotId ? { ...snapshot, camera: { x: 1, y: 0, width: 1920, height: 1080 } } : snapshot)) } };
    expect(framesOf('x', moved)[0]?.hash).not.toBe(first.hash);
  });
});

describe('frameSources', () => {
  it('leaves out the v1 of a rebuilt use case and keeps the v1 of a kept one', async () => {
    const keys = (await frameSources(await mkdtemp(path.join(tmpdir(), 'kf-')))).map(({ source }) => source.key);
    expect(keys).toContain('demo:kl5-02-timeline-history');
    expect(keys).toContain('demo:beyond-slides');
    expect(keys).not.toContain('demo:kl3-06-move-on-keep-goal');
  });

  it('marks the best stories from the real gallery and never a v2', async () => {
    const sources = (await frameSources(galleryRoot())).map(({ source }) => source);
    const best = new Map(sources.map((source) => [source.key, source.best]));
    expect(best.get('demo:kl5-02-timeline-history')).toBe(true);
    expect(best.get('v2:uc-voice-005')).toBe(false);
    expect(best.get('gallery:GAL-UC-22/free-first')).toBe(true);
  });

  it('tells how a gallery version was made', () => {
    expect(versionOrigin('b.spec.md', 'Claude Code, G1')).toBe('by-hand');
    expect(versionOrigin('a.spec.md', 'gpt-6.2-sol, run …')).toBe('spec-by-model');
    expect(versionOrigin('d-x.project.json', 'gpt-6.2-sol, free-run')).toBe('free-by-model');
    expect(versionOrigin('open-x.project.json', 'gpt-6.2-sol, mixed-run open')).toBe('mixed-by-model');
  });
});

describe('frame marks', () => {
  const change = { sourceKey: 'demo:a', snapshotId: 'p1', hash: 'h1', verdict: 'good' as const, note: '' };

  it('sets, replaces and takes away one mark without touching others', () => {
    const one = applyFrameMarkChange({ marks: [] }, change, 't1');
    const two = applyFrameMarkChange(one, { ...change, snapshotId: 'p2', verdict: 'bad' }, 't2');
    const replaced = applyFrameMarkChange(two, { ...change, verdict: 'best', note: 'Lovely' }, 't3');
    expect(replaced.marks).toEqual([
      { ...change, verdict: 'best', note: 'Lovely', at: 't3' },
      { ...change, snapshotId: 'p2', verdict: 'bad', at: 't2' },
    ]);
    expect(applyFrameMarkChange(replaced, { ...change, verdict: null }, 't4').marks.map((mark) => mark.snapshotId)).toEqual(['p2']);
  });

  it('writes the file and backs up the one before', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'fm-'));
    const backups = path.join(root, 'backups');
    expect(await readFrameMarks(root)).toEqual({ marks: [] });
    await writeFrameMarks(applyFrameMarkChange({ marks: [] }, change, 't1'), root, backups);
    await writeFrameMarks(applyFrameMarkChange({ marks: [] }, { ...change, verdict: 'fix' }, 't2'), root, backups);
    expect((await readFrameMarks(root)).marks[0]?.verdict).toBe('fix');
    expect((await readdir(backups)).length).toBe(1);
    expect(JSON.parse(await readFile(path.join(root, 'frame-marks.json'), 'utf8')).marks).toHaveLength(1);
  });
});
