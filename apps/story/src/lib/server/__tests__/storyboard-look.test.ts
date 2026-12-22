import { describe, expect, it } from 'vitest';
import { assembleKeyFrames, compareKeyFrames, KEY_FRAMES_FIXTURES, THEME_PRESETS, withThemePreset, type FontId, type Project, type ThemePresetId } from '@visual-flow/story-core';
import { newStoryboard, newVersionSchema, type NewVersion, type StoryboardDoc, type StoryboardVersion } from '@/lib/storyboard-doc';
import { newLookVersion } from '../storyboard-look';

const NOW = new Date('2026-12-22T10:00:00.000Z');
const AT = '2026-12-22T11:00:00.000Z';
const { parcel } = KEY_FRAMES_FIXTURES;
const TEXTS = parcel.segments.map(({ text }) => text);
const ANSWER = JSON.stringify(parcel.answer, null, 1);
const WITH_PALETTE = JSON.stringify({ ...parcel.answer, palette: { primary: '#ff0000' } });
type Base = Parameters<typeof newLookVersion>[1];
type Params = { name: string; preset: string }[];

const drawn = (answer: string, theme: ThemePresetId | null, font: FontId = 'inter'): Project => {
  const { project } = assembleKeyFrames(JSON.parse(answer), parcel.segments, 'key-frames', { font });
  if (project === null) throw new Error('The parcel did not assemble');
  return withThemePreset(project, theme);
};
const versionOf = (params: Params, over: Partial<StoryboardVersion> = {}): StoryboardVersion => ({
  id: 'v3',
  createdAt: NOW.toISOString(),
  mode: 'storyboard',
  input: {
    schema: 1,
    made: 'model',
    format: 'key-frames',
    script: { segments: TEXTS },
    guide: { core: 'mixed/v3/core.md', version: 'g-1', params, notes: [] },
    run: { at: NOW.toISOString(), attempts: 3, faults: 9, costUsd: 0.4, seconds: 50, file: 'old.json', warnings: ['An old warning.'] },
  },
  answerFile: 'v3.answer.json',
  projectFile: 'v3.project.json',
  promptFile: 'v3.prompt.json',
  costUsd: 0.4,
  seconds: 50,
  scenes: [
    { sceneId: 'scene-a', title: 'In the warehouse', shows: '', first: 1, last: 2, answerSceneId: 'warehouse' },
    { sceneId: null, title: 'On the road', shows: '', first: 3, last: 4, answerSceneId: 'delivery' },
  ],
  ...over,
});
const OCEAN: Params = [{ name: 'style', preset: 'plain' }, { name: 'theme', preset: 'ocean' }, { name: 'pace', preset: 'calm' }];
const baseOf = (over: Partial<Base> = {}): Base => ({ version: versionOf(OCEAN), answer: ANSWER, project: drawn(ANSWER, 'ocean'), ...over });
function docOf(themeId: StoryboardDoc['settings']['themeId'], font: FontId = 'inter'): StoryboardDoc {
  const doc = newStoryboard('parcel-1a2b3c', 'Parcel', NOW);
  return { ...doc, settings: { ...doc.settings, themeId, font } };
}
function lookOf(doc: StoryboardDoc, base = baseOf()) {
  const made = newLookVersion(doc, base, AT);
  if (!made.ok) throw new Error(made.error);
  return made;
}
const stored = (version: NewVersion, id: string): Base => ({
  version: { id, createdAt: AT, mode: version.mode, basedOn: 'v3', input: version.input, answerFile: `${id}.answer.json`, projectFile: `${id}.project.json`, promptFile: null, costUsd: 0, seconds: 0, ...(version.scenes ? { scenes: version.scenes } : {}) },
  answer: version.answer,
  project: version.project as Project,
});

describe('newLookVersion', () => {
  it('draws the same storyboard in new colours: only the theme differs', () => {
    const base = baseOf();
    const { version, sides } = lookOf(docOf('daylight'), base);
    const { theme, ...project } = version.project as Project;
    const { theme: _theme, ...before } = base.project as Project;
    expect(project).toEqual(before);
    expect(theme?.background).toBe(THEME_PRESETS.daylight.background);
    const { frames } = compareKeyFrames(sides.before, sides.after);
    expect(frames.map(({ change }) => change)).toEqual(['same', 'same', 'same', 'same']);
    expect(() => newVersionSchema.parse(version)).not.toThrow();
  });

  it('assembles it in a new font: the same ids, words and key frames', () => {
    const { version, sides } = lookOf(docOf('ocean', 'lora'));
    const project = version.project as Project;
    const before = baseOf().project as Project;
    expect(project.theme).toMatchObject({ font: 'lora', background: THEME_PRESETS.ocean.background });
    expect(project.story.elements.map(({ id }) => id)).toEqual(before.story.elements.map(({ id }) => id));
    expect(project.story.snapshots.map(({ id }) => id)).toEqual(before.story.snapshots.map(({ id }) => id));
    expect(sides.after.sheet.rows.map(({ title }) => title)).toEqual(sides.before.sheet.rows.map(({ title }) => title));
  });

  it('says what it is: its base, no cost, its run counted anew, the scenes, and no prompt', () => {
    const { version } = lookOf(docOf('daylight', 'lora'));
    expect(version).toMatchObject({ mode: 'look', basedOn: 'v3', costUsd: 0, seconds: 0, answer: ANSWER, scenes: versionOf([]).scenes });
    expect(version.input.note).toBe('New look of v3: Daylight, Lora.');
    expect(version.input.run).toEqual({ at: AT, attempts: 0, faults: 0, costUsd: 0, seconds: 0 });
    expect('prompt' in version).toBe(false);
  });

  it('counts the faults and warnings of the storyboard as it is now', () => {
    const gone = JSON.stringify({ ...parcel.answer, elements: (parcel.answer.elements as { id: string }[]).map((element) => (element.id === 'parcel' ? { ...element, content: { kind: 'icon', icon: 'lucide:not-an-icon' } } : element)) });
    expect(lookOf(docOf('daylight'), baseOf({ answer: gone, project: drawn(gone, 'ocean') })).version.input.run?.faults).toBeGreaterThan(0);
  });

  it('replaces the theme of the guide in its place, adds it, or takes it out', () => {
    const paramsOf = (doc: StoryboardDoc, base?: Base) => lookOf(doc, base).version.input.guide?.params;
    expect(paramsOf(docOf('daylight'))).toEqual([OCEAN[0], { name: 'theme', preset: 'daylight' }, OCEAN[2]]);
    const chosen = baseOf({ version: versionOf([OCEAN[0] as Params[number]]), project: drawn(ANSWER, null) });
    expect(paramsOf(docOf('daylight'), chosen)).toEqual([OCEAN[0], { name: 'theme', preset: 'daylight' }]);
    const own = lookOf(docOf('model'), baseOf({ answer: WITH_PALETTE, project: drawn(WITH_PALETTE, 'ocean') })).version;
    expect(own.input.guide?.params).toEqual([OCEAN[0], OCEAN[2]]);
    expect((own.project as Project).theme?.palette.primary).toBe('#ff0000');
    expect(own.input.note).toBe("New look of v3: the model's colours, Inter.");
  });

  it('works for a version from before scenes were stored', () => {
    const { scenes: _scenes, ...old } = versionOf(OCEAN);
    const { version } = lookOf(docOf('daylight'), baseOf({ version: old }));
    expect(version.scenes?.map(({ sceneId, answerSceneId, first, last }) => [sceneId, answerSceneId, first, last])).toEqual([[null, 'warehouse', 1, 2], [null, 'delivery', 3, 4]]);
  });

  it('works on a new look, and back again to the first', () => {
    const first = stored(lookOf(docOf('daylight', 'lora')).version, 'v4');
    const back = lookOf(docOf('ocean'), first).version;
    expect(back.basedOn).toBe('v4');
    expect(back.project).toEqual(baseOf().project);
    expect(newLookVersion(docOf('daylight', 'lora'), first, AT).ok).toBe(false);
  });

  it.each<[string, Base, RegExp]>([
    ['an animated draft', baseOf({ version: versionOf(OCEAN, { mode: 'animated' }) }), /version v3 is an animated draft\.$/],
    ['an answer that does not read', baseOf({ answer: 'Sorry.' }), /can no longer be read/],
    ['no answer', baseOf({ answer: null }), /can no longer be read/],
    ['no project', baseOf({ project: null }), /can no longer be read/],
    ['the look it has', baseOf({ version: versionOf([{ name: 'theme', preset: 'daylight' }]), project: drawn(ANSWER, 'daylight') }), /^This storyboard has these colours and this font already\.$/],
  ])('refuses %s', (_, base, error) => {
    expect(newLookVersion(docOf('daylight'), base, AT)).toEqual({ ok: false, status: 400, error: expect.stringMatching(error) });
  });
});
