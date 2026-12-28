import { describe, expect, it } from 'vitest';
import type { StoryboardVersion, VersionMode } from '@/lib/storyboard-doc';
import { stepMeta, versionModeText } from '../studio-steps';
import { versionOptionText } from '../VersionBar';
import { storedDoc } from './fake-api';
import { asDraft } from './parcel-versions';

/** The words *Compare* and the picker show, and those of the step's line. */
const WORDS: readonly [VersionMode, string, string][] = [
  ['storyboard', 'Storyboard', 'Storyboard'],
  ['animated', 'Animated draft', 'Animated draft'],
  ['update', 'Update of v1', 'Update'],
  ['scenes', 'New scenes on v1', 'New scenes'],
  ['look', 'New look of v1', 'New look'],
];

describe('the words of a version mode', () => {
  it.each(WORDS)('names %s', (mode, words, label) => {
    const base = storedDoc();
    const v1 = base.versions[0] as StoryboardVersion;
    const version: StoryboardVersion = { ...v1, id: 'v2', mode, ...(words.endsWith('v1') ? { basedOn: 'v1' } : {}) };
    expect(versionModeText(version)).toBe(words);
    expect(versionOptionText(version, 'v2', (id) => id)).toMatch(new RegExp(`^v2 · ${words} · .+ \\(current\\)$`));
    expect(stepMeta(4, { ...base, versions: [v1, version] }, 'v2')).toBe(`Version 2 of 2 · ${label}`);
  });

  it.each<[VersionMode, Partial<StoryboardVersion>, string, string]>([
    ['update', { basedOn: 'v1' }, 'Animated draft · update of v1', 'Animated draft · update'],
    ['look', { basedOn: 'v1' }, 'Animated draft · new look of v1', 'Animated draft · new look'],
    ['copy', { copiedFrom: 'v1' }, 'Animated draft · copy of another variant', 'Animated draft · copy'],
  ])('says first that it holds an animated draft: %s', (mode, over, words, label) => {
    const base = storedDoc();
    const v1 = base.versions[0] as StoryboardVersion;
    const version: StoryboardVersion = { ...asDraft(v1), id: 'v2', mode, ...over };
    expect(versionModeText(version)).toBe(words);
    expect(stepMeta(4, { ...base, versions: [v1, version] }, 'v2')).toBe(`Version 2 of 2 · ${label}`);
  });
});
