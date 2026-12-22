import { describe, expect, it } from 'vitest';
import type { StoryboardNote } from '@/lib/storyboard-doc';
import { boardStates } from '../frame-states';
import { sceneApproval, sceneApprovalLine } from '../scene-approval';
import type { FrameView, StoryboardView } from '../storyboard-view';

const frame = (label: string): FrameView => ({ snapshotId: `f${label}`, label, title: label, seconds: 0, segments: [], isFirst: false, hint: null, keeps: [] });
const SIX = ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6'].map(frame);
const viewOf = (frames: FrameView[]): StoryboardView => ({ scenes: [{ sceneId: 's', number: 1, title: 'Steps', frames }], keyVisuals: [], blocks: [] });

/** The line and the lists of one scene whose frames are approved or noted by label. */
function approvalOf({ approved = [], noted = [], frames = SIX }: { approved?: string[]; noted?: string[]; frames?: FrameView[] }) {
  const view = viewOf(frames);
  const states = boardStates(view, undefined);
  const made = new Map(frames.map(({ snapshotId, label }) => [snapshotId, { isApproved: approved.includes(label), notes: noted.includes(label) ? 1 : 0 }]));
  const approval = sceneApproval(view.scenes[0]!, { ...states, frames: made });
  return { approval, line: sceneApprovalLine(view, approval) };
}

describe('sceneApproval', () => {
  it('sorts the frames into open, noted and approved; an approved frame with a note is approved', () => {
    expect(approvalOf({ approved: ['1.1', '1.3'], noted: ['1.2', '1.3'] }).approval).toEqual({ open: ['f1.4', 'f1.5', 'f1.6'], noted: ['f1.2'], approved: ['f1.1', 'f1.3'] });
  });

  it('does not count notes on the scene', () => {
    const view = viewOf(SIX);
    const note: StoryboardNote = { id: 'n', scope: 'scene', target: 's', versionId: 'v1', text: 'Faster', at: '2026-12-22T10:00:00.000Z' };
    const states = { ...boardStates(view, undefined), sceneNotes: new Map([[note.target!, 1]]) };
    expect(sceneApproval(view.scenes[0]!, states).open).toHaveLength(6);
  });
});

describe('sceneApprovalLine', () => {
  it.each([
    [{}, 'Approves frames 1.1 to 1.6.'],
    [{ approved: ['1.1', '1.2', '1.4', '1.5', '1.6'] }, 'Approves frame 1.3.'],
    [{ approved: ['1.2', '1.6'] }, 'Approves frames 1.1 and 1.3 to 1.5.'],
    [{ approved: ['1.6'], noted: ['1.2'] }, 'Approves frames 1.1 and 1.3 to 1.5. Leaves out 1.2: it has a note of its own.'],
    [{ noted: ['1.2', '1.6'] }, 'Approves frames 1.1 and 1.3 to 1.5. Leaves out 1.2 and 1.6: they have notes of their own.'],
    [{ approved: ['1.1', '1.3', '1.4', '1.5', '1.6'], noted: ['1.2'] }, '1.2 is left out: it has a note of its own.'],
    [{ approved: ['1.1', '1.3', '1.4', '1.5'], noted: ['1.2', '1.6'] }, '1.2 and 1.6 are left out: they have notes of their own.'],
    [{ approved: ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6'], noted: ['1.2'] }, 'All frames are approved.'],
  ])('%j', (scene, line) => {
    expect(approvalOf(scene).line).toBe(line);
  });

  it('speaks of the one frame of a scene', () => {
    expect(approvalOf({ frames: [frame('1.1')] }).line).toBe('Approves frame 1.1.');
  });
});
