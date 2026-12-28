import { beforeEach, describe, expect, it } from 'vitest';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_SCENES, PARCEL_V1 } from '@/components/create/__tests__/parcel-versions';
import * as store from '@/lib/server/storyboards';
import { linkEdition } from '../answers';
import { openForTool } from '../open-storyboard';
import { useTempStudio } from './mcp-client';

useTempStudio();

describe('openForTool', () => {
  let id = '';
  /** Two variants: v1 in e1, v2 in e2. */
  beforeEach(async () => {
    id = (await store.createStoryboard('Parcel', new Date(), undefined, { scenes: PARCEL_SCENES })).id;
    const { mode, input, costUsd, seconds } = PARCEL_V1;
    const version = { mode, input, costUsd, seconds, answer: PARCEL_ANSWER, project: PARCEL_PROJECT };
    await store.addVersion(id, version);
    await store.createEdition(id, { name: 'Short', from: 'e1', shape: '16:9', start: 'empty', look: 'shared' });
    await store.addVersion(id, version, new Date(), undefined, 'e2');
  });

  it('asks for the variant without a variant and a version', async () => {
    await expect(openForTool(id)).rejects.toThrow('This storyboard has several variants. Give editionId: e1 "Original" (16:9), e2 "Short" (16:9).');
  });

  it('finds the variant that holds the version', async () => {
    expect((await openForTool(id, undefined, 'v1')).editionId).toBe('e1');
    expect((await openForTool(id, undefined, 'v2')).editionId).toBe('e2');
    await expect(openForTool(id, undefined, 'v9')).rejects.toThrow('No such version.');
  });

  it('opens the variant that is named', async () => {
    expect((await openForTool(id, 'e2')).editionId).toBe('e2');
  });

  it('takes a version only from the variant that is named', async () => {
    expect((await openForTool(id, 'e2', 'v2')).editionId).toBe('e2');
    await expect(openForTool(id, 'e2', 'v1')).rejects.toThrow('No such version.');
  });

  it('does not know another storyboard', async () => {
    await expect(openForTool('none-abcdef', undefined, 'v1')).rejects.toThrow('No such storyboard.');
  });
});

describe('linkEdition', () => {
  const summary = { id: 'e1' } as store.EditionView['editions'][number];

  it('names the variant when the call did, or when there are several', () => {
    expect(linkEdition({ editions: [summary], editionId: 'e1' })).toBeUndefined();
    expect(linkEdition({ editions: [summary], editionId: 'e1' }, 'e1')).toBe('e1');
    expect(linkEdition({ editions: [summary, summary], editionId: 'e2' })).toBe('e2');
  });
});
