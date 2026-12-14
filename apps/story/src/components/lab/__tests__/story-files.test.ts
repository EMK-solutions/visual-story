import { beforeEach, expect, it, vi } from 'vitest';
import { EMPTY_REVIEW } from '../review';
import { holdsVersion, savedVersion, saveStoryFiles } from '../story-files';
import type { ScriptAttempt } from '../test-runs';

const { saveScript, fetchScript, fetchIfThere } = vi.hoisted(() => ({ saveScript: vi.fn(), fetchScript: vi.fn(), fetchIfThere: vi.fn() }));
vi.mock('../lab-api', () => ({ saveScript, fetchScript, fetchIfThere }));

beforeEach(() => void saveScript.mockReset().mockResolvedValue(undefined));

const files = { spec: '# Lantern', script: '{}', review: EMPTY_REVIEW };

it('saves the script of the author first, then the pictures and the review', async () => {
  await saveStoryFiles('lantern', { ...files, narration: 'It shines.' });
  expect(saveScript.mock.calls).toEqual([
    ['lantern', 'It shines.', 'narration'],
    ['lantern', '# Lantern', 'spec'],
    ['lantern', '{}', 'script'],
    ['lantern', JSON.stringify(EMPTY_REVIEW, null, 2), 'review'],
  ]);
});

it('leaves the script of the author alone when none is given', async () => {
  await saveStoryFiles('lantern', files);
  expect(saveScript.mock.calls.map(([, , kind]) => kind)).toEqual(['spec', 'script', 'review']);
});

it('stops at the first file that fails', async () => {
  saveScript.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('No connection.'));
  await expect(saveStoryFiles('lantern', files)).rejects.toThrow('No connection.');
  expect(saveScript).toHaveBeenCalledTimes(2);
});

it('holds the saved version of a story last, and a spec on screen that was not saved before it', async () => {
  const specOf = (size: string) => `# Lantern\n\n## Light\n### Key snapshot: lantern\n- layout: center\n- size: ${size}\n- items: Lantern (lamp)\n- say: It shines.\n`;
  fetchScript.mockResolvedValue('{"id":"saved"}');
  fetchIfThere.mockImplementation(async (_name: string, kind: string) => ({ spec: specOf('large'), narration: 'It shines.' })[kind] ?? null);
  const at = new Date('2026-12-14T10:00:00.000Z');
  expect((await savedVersion('lantern', specOf('large'), at)).scripts).toHaveLength(1);
  const kept = await savedVersion('lantern', specOf('small'), at);
  expect(kept).toMatchObject({ archived: true, brief: 'It shines.', narration: { name: 'lantern', seconds: null }, outline: { text: specOf('large') }, review: EMPTY_REVIEW });
  expect(kept.scripts.map((attempt) => attempt.outline)).toEqual([specOf('small'), specOf('large')]);
  expect(kept.scripts.at(-1)?.script).toEqual({ id: 'saved' });
});

it('is no saved version when a file can not be read', async () => {
  fetchScript.mockResolvedValue('{}');
  fetchIfThere.mockRejectedValue(new Error('No connection.'));
  await expect(savedVersion('lantern', '', new Date())).rejects.toThrow('No connection.');
});

it('finds the saved version in a run only when it is the latest attempt that has pictures', () => {
  const attempt = (outline: string, script: unknown): ScriptAttempt => ({ at: '', trigger: 'compile', outline, outlineEdited: false, ok: script !== null, fallback: null, issues: [], script });
  const version = { scripts: [attempt('# B\n', { id: 'b' })] };
  expect(holdsVersion({ scripts: [attempt('# A', { id: 'a' }), attempt('# B', { id: 'b' }), attempt('# C', null)] }, version)).toBe(true);
  expect(holdsVersion({ scripts: [attempt('# B', { id: 'b' }), attempt('# A', { id: 'a' })] }, version)).toBe(false);
  expect(holdsVersion({ scripts: [attempt('# B', { id: 'other' })] }, version)).toBe(false);
  expect(holdsVersion({ scripts: [] }, version)).toBe(false);
});
