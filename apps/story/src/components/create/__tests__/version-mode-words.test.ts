import { describe, expect, it } from 'vitest';
import type { StoryboardVersion, VersionMode } from '@/lib/storyboard-doc';
import { stepMeta, versionModeText } from '../studio-steps';
import { versionOptionText } from '../VersionBar';
import { storedDoc } from './fake-api';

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
    expect(versionOptionText(version, 'v2')).toMatch(new RegExp(`^v2 · ${words} · .+ \\(current\\)$`));
    expect(stepMeta(4, { ...base, versions: [v1, version], currentVersionId: 'v2' })).toBe(`Version 2 of 2 · ${label}`);
  });
});
