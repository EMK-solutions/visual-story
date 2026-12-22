import { fixedInputOf, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import type { NoteReach } from '@/lib/storyboard-notes';
import { frameRanges, noteLabel, reachLine } from '../reach-words';
import type { SelectionTarget } from '../selection';
import { sheetOfVersion, storyboardView, type FrameView, type SceneView, type StoryboardView } from '../storyboard-view';
import { PARCEL_ANSWER, PARCEL_PROJECT } from './parcel-versions';
import { elementRef, partOf, stepsParts } from './steps-parts';

const frame = (label: string): FrameView => ({ snapshotId: label, label, title: '', seconds: 0, segments: [], isFirst: false, hint: null, keeps: [] });
const scene = (number: number, count: number): SceneView => ({ sceneId: `s${number}`, number, title: 'Steps', frames: Array.from({ length: count }, (_, index) => frame(`${number}.${index + 1}`)) });
const VIEW: StoryboardView = { scenes: [scene(1, 6), scene(2, 2)], keyVisuals: [], blocks: [] };

describe('frameRanges', () => {
  it.each([
    [['1.2'], '1.2'],
    [['1.2', '1.1'], '1.1 and 1.2'],
    [['1.3', '1.1'], '1.1 and 1.3'],
    [['1.2', '1.3', '1.4'], '1.2 to 1.4'],
    [['1.5', '1.6', '2.1'], '1.5, 1.6 and 2.1'],
    [['2.1', '1.2', '1.3', '1.4', '1.5', '1.6'], '1.2 to 1.6 and 2.1'],
    [['1.1', '1.2', '1.3', '1.5'], '1.1 to 1.3 and 1.5'],
    [['gone'], ''],
  ])('names %j as %s', (ids, words) => {
    expect(frameRanges(VIEW, ids)).toBe(words);
  });
});

describe('reachLine', () => {
  const line = (reach: NoteReach, ...approved: string[]) => reachLine(VIEW, reach, (id) => approved.includes(id));
  const s1 = { scope: 'scene', target: 's1' } as const;
  const s2 = { scope: 'scene', target: 's2' } as const;

  it.each([
    [line({ scope: 'frame', target: '1.2' }), 'Only frame 1.2 may change.', false],
    [line({ scope: 'frame', target: '1.2' }, '1.2'), 'No frame may change: 1.2 is approved.', true],
    [line(s1, '1.1'), 'May change frames 1.2 to 1.6. 1.1 is approved and stays.', false],
    [line(s1, '1.1', '1.3'), 'May change frames 1.2 and 1.4 to 1.6. 1.1 and 1.3 are approved and stay.', false],
    [line(s2, '2.1'), 'May change frame 2.2. 2.1 is approved and stays.', false],
    [line(s2, '2.1', '2.2'), 'No frame may change: 2.1 and 2.2 are approved.', true],
    [line({ scope: 'story' }), 'May change frames 1.1 to 1.6, 2.1 and 2.2.', false],
  ])('says %j', (answer, text, isIdle) => {
    expect(answer).toEqual({ text, isIdle });
  });

  it('names the frames an update with that one note leaves free', () => {
    const project = PARCEL_PROJECT as Project;
    const sheet = sheetOfVersion(project, PARCEL_ANSWER);
    const view = storyboardView(project, sheet);
    const all = sheet.rows.map((row) => row.snapshotId);
    const reaches: NoteReach[] = [{ scope: 'story' }, ...view.scenes.map(({ sceneId }) => ({ scope: 'scene' as const, target: sceneId })), ...all.map((id) => ({ scope: 'frame' as const, target: id }))];
    for (const reach of reaches) {
      for (const approved of [[], ['p1'], ['p1', 'p2'], ['p2', 'p4'], all]) {
        const fixed = fixedInputOf(sheet, { notes: [{ handle: 'N1', text: 'Green', ...reach }], approved });
        const free = all.filter((id) => !fixed.frames.includes(id));
        const { text, isIdle } = reachLine(view, reach, (id) => approved.includes(id));
        expect(isIdle).toBe(free.length === 0);
        if (free.length > 0) expect(text).toMatch(new RegExp(`frames? ${frameRanges(view, free).replaceAll('.', '\\.')}( may change)?\\.`));
      }
    }
  });
});

describe('noteLabel', () => {
  const label = (target: SelectionTarget, path = [] as ReturnType<typeof stepsParts>) => noteLabel({ frameId: '1.2', sceneId: 's1', target, isChosen: true }, path, scene(1, 2), frame('1.2'));
  it('names the place of the note', () => {
    const brief = partOf(stepsParts('k2'), elementRef('brief'));
    expect(label({ kind: 'part', part: brief }, [brief])).toBe('Note on The brief step, frame 1.2');
    expect(label({ kind: 'frame' })).toBe('Note on frame 1.2');
    expect(label({ kind: 'scene' })).toBe('Note on scene 1 · Steps');
    expect(label({ kind: 'story' })).toBe('Note on the story');
  });
});
