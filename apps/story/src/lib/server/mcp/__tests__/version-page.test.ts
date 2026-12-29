import type { Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { asDraft, PARCEL_ANSWER, PARCEL_NOTES, PARCEL_PROJECT, PARCEL_V1, SCENES_ANSWER, SCENES_PROJECT, scenesVersion, UPDATE_REASON, updateVersion } from '@/components/create/__tests__/parcel-versions';
import { STEPS_ANSWER, STEPS_PROJECT } from '@/components/create/__tests__/steps-parts';
import { sheetOfVersion, storyboardView, type BlockView, type StoryboardView } from '@/components/create/storyboard-view';
import type { StoryboardNote, StoryboardVersion } from '@/lib/storyboard-doc';
import { VERSION_ANSWER_CHARS, VERSION_LIMITS, versionHead, versionPage, versionScenes, type SceneAnswer } from '../version-page';

const HARD_LIMIT = 40_000;
const AT = '2026-12-01T12:00:00.000Z';

const PROJECT = PARCEL_PROJECT as Project;
const PARCEL = storyboardView(PROJECT, sheetOfVersion(PROJECT, PARCEL_ANSWER));
const NO_MARKS = { notes: [], approvals: [] };
const note = (number: number, over: Partial<StoryboardNote> = {}): StoryboardNote => ({ id: `n-${number}`, scope: 'story', versionId: 'v1', text: `Note ${number}`, at: AT, ...over });
const framesOf = (scenes: readonly SceneAnswer[]) => scenes.flatMap(({ frames }) => frames) as Record<string, unknown>[];

/** Every page from the first scene on. */
function allPages(head: Record<string, unknown>, scenes: readonly SceneAnswer[]) {
  const pages = [versionPage(head, scenes, 1)];
  for (let next = pages[0]?.nextScene; next !== undefined; next = pages.at(-1)?.nextScene) pages.push(versionPage(head, scenes, next));
  return pages;
}

describe('versionHead', () => {
  it('says how the version was made and names the key visuals with their places', () => {
    const head = versionHead({ version: PARCEL_V1 }, PARCEL, NO_MARKS);
    expect(head).toMatchObject({ made: 'Storyboard', holds: 'key frames', model: 'GPT-6.2 Sol', createdAt: PARCEL_V1.createdAt, credits: 40, answers: 1, faultsLeft: 0 });
    expect(head.keyVisuals).toEqual(PARCEL.keyVisuals.map(({ id, name, role, frameLabels }) => ({ id, name, role, seenIn: frameLabels })));
    expect(PARCEL.keyVisuals.find(({ id }) => id === 'parcel')?.frameLabels).toContain('1.2');
    expect(['warnings', 'notApplied', 'notesToCheck', 'notes'].filter((name) => name in head)).toEqual([]);
  });

  it('leaves out what is not known', () => {
    const { run: _run, ...input } = PARCEL_V1.input;
    const head = versionHead({ version: { ...PARCEL_V1, costUsd: null, input } }, PARCEL, NO_MARKS);
    expect(['credits', 'answers', 'faultsLeft'].filter((name) => name in head)).toEqual([]);
  });

  it('names the building blocks', () => {
    const steps = storyboardView(STEPS_PROJECT, sheetOfVersion(STEPS_PROJECT, STEPS_ANSWER));
    expect(steps.blocks.length).toBeGreaterThan(0);
    expect(versionHead({ version: PARCEL_V1 }, steps, NO_MARKS).blocks).toEqual(steps.blocks.map(({ block, frameLabels }) => ({ id: block.id, name: block.name, seenIn: frameLabels })));
  });

  it('gives the newest notes of the version, cut, and how many there are', () => {
    const own = Array.from({ length: VERSION_LIMITS.notes + 5 }, (_, index) => note(index + 1));
    const last = note(99, { scope: 'frame', target: 'p3', text: 'x'.repeat(VERSION_LIMITS.noteChars + 1) });
    const { notes } = versionHead({ version: PARCEL_V1 }, PARCEL, { notes: [...own, last, note(100, { versionId: 'v2' })] }) as { notes: { total: number; newest: StoryboardNote[] } };
    expect([notes.total, notes.newest.length]).toEqual([VERSION_LIMITS.notes + 6, VERSION_LIMITS.notes]);
    expect(notes.newest[0]).toEqual({ id: 'n-99', scope: 'frame', target: 'p3', text: `${'x'.repeat(VERSION_LIMITS.noteChars - 1)}…` });
    expect(notes.newest[1]).toEqual({ id: `n-${VERSION_LIMITS.notes + 5}`, scope: 'story', text: `Note ${VERSION_LIMITS.notes + 5}` });
  });

  it('never cuts a character in two', () => {
    const text = `${'x'.repeat(VERSION_LIMITS.noteChars - 2)}😀😀`;
    const { notes } = versionHead({ version: PARCEL_V1 }, PARCEL, { notes: [note(1, { text })] }) as { notes: { newest: StoryboardNote[] } };
    expect(notes.newest[0]?.text).toBe(`${'x'.repeat(VERSION_LIMITS.noteChars - 2)}…`);
  });

  it('gives the notes that an update did not carry out and those to check', () => {
    const version = updateVersion();
    const update = { ...version.update, toCheck: [PARCEL_NOTES[0]?.id ?? ''] } as StoryboardVersion['update'];
    expect(versionHead({ version: { ...version, update } }, PARCEL, NO_MARKS)).toMatchObject({
      made: 'Update of v1',
      notApplied: [{ noteId: PARCEL_NOTES[1]?.id, partly: false, reason: UPDATE_REASON }],
      notesToCheck: [PARCEL_NOTES[0]?.id],
    });
  });

  it('cuts the warnings and says how many there are', () => {
    const warnings = Array.from({ length: VERSION_LIMITS.warnings + 1 }, (_, index) => `Warning ${index + 1}`);
    const run = { at: AT, attempts: 1, faults: 0, costUsd: null, seconds: 1, warnings };
    const head = versionHead({ version: { ...PARCEL_V1, input: { ...PARCEL_V1.input, run } } }, PARCEL, NO_MARKS);
    expect(head.warnings).toEqual(warnings.slice(0, -1));
    expect(head.warningsTotal).toBe(warnings.length);
  });
});

describe('versionScenes', () => {
  it('gives each scene with its key frames, their words and the hint into them', () => {
    const scenes = versionScenes(PARCEL, { version: PARCEL_V1 }, NO_MARKS);
    expect(scenes.map(({ id, number, title }) => ({ id, number, title }))).toEqual(PARCEL.scenes.map(({ sceneId, number, title }) => ({ id: sceneId, number, title })));
    const frames = framesOf(scenes);
    expect(frames.map(({ id, place }) => [id, place])).toEqual([['p1', '1.1'], ['p2', '1.2'], ['p3', '2.1'], ['p4', '2.2']]);
    expect(frames[0]?.words).toBe(PARCEL_V1.input.script.segments[0]);
    expect(frames[0]).not.toHaveProperty('hint');
    expect(frames[2]?.hint).toMatchObject({ moves: 'move + replace', text: "The parcel goes on while the customer's house takes the warehouse's place." });
    expect(frames[2]).not.toHaveProperty('isApproved');
    expect(scenes[0]).not.toHaveProperty('scriptSceneId');
  });

  it('marks the approved key frames of this version only', () => {
    const approvals = [{ versionId: 'v1', frameId: 'p2', at: AT }, { versionId: 'v2', frameId: 'p3', at: AT }];
    const frames = framesOf(versionScenes(PARCEL, { version: PARCEL_V1 }, { approvals }));
    expect(frames.filter((frame) => 'isApproved' in frame)).toMatchObject([{ id: 'p2', isApproved: true }]);
  });

  it('names the scene of the script where the version knows it', () => {
    const project = SCENES_PROJECT as Project;
    const version = scenesVersion();
    const known = versionScenes(storyboardView(project, sheetOfVersion(project, SCENES_ANSWER)), { version }, NO_MARKS);
    expect(known.map(({ scriptSceneId }) => scriptSceneId)).toEqual(version.scenes?.map(({ sceneId }) => sceneId));
  });

  it('has no hints and no key visuals for an animated draft', () => {
    const version = asDraft(PARCEL_V1);
    expect(framesOf(versionScenes(PARCEL, { version }, NO_MARKS)).some((frame) => 'hint' in frame)).toBe(false);
    const head = versionHead({ version }, PARCEL, NO_MARKS);
    expect(head).toMatchObject({ made: 'Animated draft', holds: 'animated draft' });
    expect(head).not.toHaveProperty('keyVisuals');
  });
});

describe('versionPage', () => {
  const scene = (number: number, chars: number): SceneAnswer => ({ id: `scene-${number}`, number, title: `Scene ${number}`, frames: [{ id: `f${number}`, words: 'a'.repeat(chars) }] });
  const head = { made: 'Storyboard' };

  it('gives a short version in one page', () => {
    const scenes = [scene(1, 10), scene(2, 10)];
    expect(versionPage(head, scenes, 1)).toEqual({ ...head, scenes });
  });

  it('breaks between scenes, with the head only on the first page, and gives every scene once', () => {
    const scenes = [1, 2, 3, 4, 5, 6, 7].map((number) => scene(number, VERSION_ANSWER_CHARS * 0.3));
    const pages = allPages(head, scenes);
    expect(pages.map((page) => page.scenes.length)).toEqual([3, 3, 1]);
    expect(pages.map((page) => 'made' in page)).toEqual([true, false, false]);
    expect(pages.flatMap((page) => page.scenes)).toEqual(scenes);
    for (const page of pages) expect(JSON.stringify(page).length).toBeLessThanOrEqual(VERSION_ANSWER_CHARS);
  });

  it('gives a scene that is longer than the limit alone', () => {
    const page = versionPage(head, [scene(1, VERSION_ANSWER_CHARS + 1), scene(2, 1)], 1);
    expect([page.scenes.length, page.nextScene]).toEqual([1, 2]);
  });

  it('stays under the hard limit for a full version', () => {
    const labels = Array.from({ length: 120 }, (_, index) => `${Math.floor(index / 3) + 1}.${(index % 3) + 1}`);
    const scenes: StoryboardView['scenes'] = Array.from({ length: 40 }, (_, at) => ({
      sceneId: `scene-${at + 1}`,
      number: at + 1,
      title: 'A title of a scene',
      frames: [1, 2, 3].map((frame) => ({
        snapshotId: `picture-${at + 1}-${frame}`,
        label: `${at + 1}.${frame}`,
        title: 'A title of a key frame',
        seconds: 1,
        segments: [{ number: 1, text: 'word '.repeat(200) }],
        isFirst: at === 0 && frame === 1,
        hint: { moves: ['move', 'count'], text: 'h'.repeat(240), keeps: [] },
        keeps: Array.from({ length: 10 }, (_, index) => `Key visual ${index}`),
      })),
    }));
    const keyVisuals = Array.from({ length: 12 }, (_, index) => ({ id: `visual-${index}`, name: 'n'.repeat(60), role: 'r'.repeat(160), elementId: `e${index}`, frames: [], frameLabels: labels }));
    const block = PARCEL.blocks[0]?.block ?? ({ id: 'element:parcel', name: 'Parcel' } as BlockView['block']);
    const blocks = Array.from({ length: 60 }, (): BlockView => ({ block: { ...block, name: 'b'.repeat(60) }, frameLabels: labels, copies: [], stillSeconds: null }));
    const notes = Array.from({ length: 200 }, (_, index) => note(index, { id: `n-00000000-0000-4000-8000-${String(index).padStart(12, '0')}`, scope: 'frame', target: 'picture-1-1', versionId: 'v2', text: 't'.repeat(2000) }));
    const update = { ...updateVersion().update, notes, notApplied: notes.map(({ id }) => ({ noteId: id, partly: false, reason: 'r'.repeat(300) })) } as StoryboardVersion['update'];
    const run = { at: AT, attempts: 3, faults: 2, costUsd: 0.1, seconds: 60, warnings: Array.from({ length: 50 }, () => 'w'.repeat(150)) };
    const version = updateVersion({ update, input: { ...PARCEL_V1.input, run } });
    const view: StoryboardView = { scenes, keyVisuals, blocks };
    const fullHead = versionHead({ version }, view, { notes });
    expect(fullHead).toMatchObject({ notAppliedTotal: 200, blocksTotal: 60, warningsTotal: 50, notes: { total: 200 } });

    const pages = allPages(fullHead, versionScenes(view, { version }, NO_MARKS));
    expect(pages.flatMap((page) => page.scenes)).toHaveLength(40);
    for (const page of pages) expect(JSON.stringify(page).length).toBeLessThan(HARD_LIMIT);
  });
});
