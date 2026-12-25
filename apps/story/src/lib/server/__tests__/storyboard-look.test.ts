import { describe, expect, it } from 'vitest';
import { assembleFreeStory, assembleKeyFrames, compareKeyFrames, DRAFT_UPDATE, stateAt, KEY_FRAMES_FIXTURES, stagingOf, THEME_PRESETS, VERTICAL_FRAME, withThemePreset, type FontId, type Project, type ThemePresetId } from '@visual-flow/story-core';
import { newStoryboard, newVersionSchema, type NewVersion, type StoryboardDoc, type StoryboardVersion } from '@/lib/storyboard-doc';
import type { StoryLayout } from '@/lib/story-format';
import { assembleStoryboard } from '../key-frames-story';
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

  it.each<[string, StoryboardDoc]>([
    ['new colours', docOf('daylight')],
    ['a new font', docOf('ocean', 'lora')],
    ["the model's colours", docOf('model')],
  ])('leaves every key frame of a project that an older engine made where it is: %s', (_, doc) => {
    const now = drawn(WITH_PALETTE, 'ocean');
    const moved = now.story.snapshots.map((still) => ({ ...still, states: Object.fromEntries(Object.entries(still.states).map(([id, state]) => [id, { ...state, x: state.x + 40 }])) }));
    const old: Project = { ...now, story: { ...now.story, snapshots: moved } };
    const { version, sides } = lookOf(doc, baseOf({ answer: WITH_PALETTE, project: old }));
    const { theme, ...project } = version.project as Project;
    const { theme: _theme, ...before } = old;
    expect(project).toEqual(before);
    expect(theme).not.toEqual(old.theme);
    expect(sides.before.project).toBe(old);
    expect(compareKeyFrames(sides.before, sides.after).frames.every(({ change }) => change === 'same')).toBe(true);
  });

  it('draws it in a new font: the same ids, words and key frames', () => {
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

  it('keeps the shape and the layouts of a staged storyboard, and finds no faults for them', () => {
    const staging = { kind: 'stacked', speaker: 'bottom' } as const;
    const layout: StoryLayout = { shape: '9:16', scenes: [{ first: 1, last: 2, staging }, { first: 3, last: 4, staging: { ...staging, speaker: 'top' } }] };
    const { project } = assembleStoryboard(parcel.answer, parcel.segments, 'key-frames', { layout });
    if (project === null) throw new Error('The parcel did not assemble');
    const version = versionOf(OCEAN);
    // Brief says 16:9 without a speaker by now.
    const { version: made, sides } = lookOf(docOf('daylight'), baseOf({ version: { ...version, input: { ...version.input, layout } }, project: withThemePreset(project, 'ocean') }));
    const drawnAnew = made.project as Project;
    expect(drawnAnew.frame).toEqual(VERTICAL_FRAME);
    expect(drawnAnew.story).toEqual(project.story);
    expect(drawnAnew.story.snapshots.map((snapshot) => stagingOf(snapshot))).toEqual(layout.scenes.flatMap((scene) => [scene.staging, scene.staging]));
    expect(made.input.layout).toEqual(layout);
    expect(made.input.run?.faults).toBe(0);
    expect(compareKeyFrames(sides.before, sides.after).frames.every(({ change }) => change === 'same')).toBe(true);
    expect(newVersionSchema.safeParse(made).success).toBe(true);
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

  it('refuses new colours for a version without a record of its guide, not a new font', () => {
    const version = versionOf([]);
    const { guide: _guide, ...input } = version.input;
    const base = baseOf({ version: { ...version, input } });
    expect(newLookVersion(docOf('daylight', 'lora'), base, AT)).toEqual({ ok: false, status: 400, error: 'Version v3 does not say which guide it was made with, so new colours cannot be recorded for it. Only its font can change.' });
    const made = lookOf(docOf('model', 'lora'), base).version;
    expect('guide' in made.input).toBe(false);
    expect((made.project as Project).theme).toEqual({ ...base.project?.theme, font: 'lora' });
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

  describe('of an animated draft', () => {
    const answer = JSON.stringify(DRAFT_UPDATE.answer);
    const script = { segments: DRAFT_UPDATE.segments.map(({ text }) => text) };
    const draftVersion = (over: Partial<StoryboardVersion> = {}): StoryboardVersion => versionOf(OCEAN, { mode: 'animated', input: { ...versionOf(OCEAN).input, format: 'v3', script }, ...over });
    const made = assembleFreeStory(DRAFT_UPDATE.answer, DRAFT_UPDATE.segments, 'v3-story', { requirePanelTypes: false }).project;
    if (made === null) throw new Error('The draft did not assemble');
    const project = withThemePreset(made, 'ocean');
    const draftBase = (over: Partial<Base> = {}): Base => ({ version: draftVersion(), answer, project, ...over });

    it.each<[string, StoryboardDoc]>([['new colours', docOf('daylight')], ['a new font', docOf('ocean', 'lora')], ["the model's choice in a new font", docOf('model', 'lora')]])('changes the theme only, no picture and no move: %s', (_, doc) => {
      const { version, sides } = lookOf(doc, draftBase());
      const after = version.project as Project;
      const { theme, ...rest } = after;
      const { theme: before, ...same } = project;
      expect(rest).toEqual(same);
      expect(theme).not.toEqual(before);
      for (let at = 0; at <= 12; at += 0.25) expect(stateAt(after, at)).toEqual(stateAt(project, at));
      expect(compareKeyFrames(sides.before, sides.after, { moves: true }).frames.map(({ change }) => change)).toEqual(['same', 'same', 'same', 'same']);
      expect([sides.after.sheet.keyVisuals, sides.after.sheet.rows.every(({ hint }) => hint === null)]).toEqual([[], true]);
    });

    it('stays a draft with its answer, its record in the new look, also after an update', () => {
      const { version } = lookOf(docOf('daylight', 'lora'), draftBase({ version: draftVersion({ mode: 'update', basedOn: 'v2' }) }));
      expect(version).toMatchObject({ mode: 'look', basedOn: 'v3', costUsd: 0, answer, input: { format: 'v3', note: 'New look of v3: Daylight, Lora.' } });
      expect(newVersionSchema.safeParse(version).success).toBe(true);
    });

    it('counts only the faults that its present look does not have', () => {
      const broken = { ...DRAFT_UPDATE.answer, elements: (DRAFT_UPDATE.answer.elements as { id: string }[]).map((element, index) => (index === 0 ? { ...element, content: { kind: 'icon', icon: 'lucide:not-an-icon' } } : element)) };
      const drawnBroken = assembleFreeStory(broken, DRAFT_UPDATE.segments, 'v3-story', { requirePanelTypes: false }).project;
      if (drawnBroken === null) throw new Error('The draft did not assemble');
      const { input } = draftVersion();
      const faultsOf = (run: StoryboardVersion['input']['run']) => {
        const { run: _run, ...rest } = input;
        const version = draftVersion({ input: { ...rest, ...(run === undefined ? {} : { run }) } });
        return lookOf(docOf('daylight', 'lora'), draftBase({ version, answer: JSON.stringify(broken), project: withThemePreset(drawnBroken, 'ocean') })).version.input.run?.faults;
      };
      expect(input.run).toBeDefined();
      expect(faultsOf(input.run && { ...input.run, faults: 0 })).toBe(0);
      expect(faultsOf(input.run && { ...input.run, faults: 2 })).toBe(2);
      expect(faultsOf(undefined)).toBeGreaterThan(0);
    });

    it('takes words that hardly showed in the present colours for no new fault, but those that showed', () => {
      const words = { kind: 'drawing', width: 400, height: 100, parts: [{ tag: 'text', attrs: { x: 10, y: 60, fontSize: 40, fill: 'tone:dark' }, text: 'Dark words' }] };
      const dark = { ...DRAFT_UPDATE.answer, elements: (DRAFT_UPDATE.answer.elements as { id: string }[]).map((element, index) => (index === 0 ? { ...element, content: words } : element)) };
      const drawnDark = assembleFreeStory(dark, DRAFT_UPDATE.segments, 'v3-story', { requirePanelTypes: false }).project;
      if (drawnDark === null) throw new Error('The draft did not assemble');
      const faultsFrom = (from: ThemePresetId, to: ThemePresetId) => {
        const version = draftVersion();
        const params = [{ name: 'theme', preset: from }];
        const run = { ...(version.input.run as NonNullable<StoryboardVersion['input']['run']>), faults: 0 };
        const input = { ...version.input, run, guide: { core: 'c', version: 'g', params, notes: [] } };
        return lookOf(docOf(to), draftBase({ version: { ...version, input }, answer: JSON.stringify(dark), project: withThemePreset(drawnDark, from) })).version.input.run?.faults;
      };
      expect(faultsFrom('midnight', 'slate')).toBe(0);
      expect(faultsFrom('daylight', 'midnight')).toBeGreaterThan(0);
    });

    it('refuses one that does not read, and the look it has', () => {
      expect(newLookVersion(docOf('daylight'), draftBase({ answer: 'Sorry.' }), AT)).toEqual({ ok: false, status: 400, error: 'Version v3 can no longer be read as an animated draft, so it cannot have a new look.' });
      expect(newLookVersion(docOf('ocean'), draftBase(), AT)).toEqual({ ok: false, status: 400, error: 'This draft has these colours and this font already.' });
    });
  });

  it.each<[string, Base, RegExp]>([
    ['an answer that does not read', baseOf({ answer: 'Sorry.' }), /can no longer be read/],
    ['no answer', baseOf({ answer: null }), /can no longer be read/],
    ['no project', baseOf({ project: null }), /can no longer be read/],
    ['the look it has', baseOf({ version: versionOf([{ name: 'theme', preset: 'daylight' }]), project: drawn(ANSWER, 'daylight') }), /^This storyboard has these colours and this font already\.$/],
  ])('refuses %s', (_, base, error) => {
    expect(newLookVersion(docOf('daylight'), base, AT)).toEqual({ ok: false, status: 400, error: expect.stringMatching(error) });
  });
});
