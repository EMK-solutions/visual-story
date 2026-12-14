import { beforeEach, expect, it, vi } from 'vitest';
import { EMPTY_REVIEW } from '../review';
import { saveStoryFiles } from '../story-files';

const saveScript = vi.hoisted(() => vi.fn());
vi.mock('../lab-api', () => ({ saveScript }));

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
