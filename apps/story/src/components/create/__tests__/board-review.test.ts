import { describe, expect, it, vi } from 'vitest';
import type { StoryboardApproval, StoryboardNote } from '@/lib/storyboard-doc';
import { boardReview } from '../board-review';
import type { ReviewActions } from '../review-actions';
import type { CreateRunState } from '../use-create-run';

const AT = '2026-12-22T10:00:00.000Z';
const note = (target: string, text = 'Bigger', versionId = 'v1'): StoryboardNote => ({ id: `n-${target}-${versionId}`, scope: 'frame', target, versionId, text, at: AT });
const approved = (frameId: string): StoryboardApproval => ({ versionId: 'v1', frameId, at: AT });
const FRAMES = ['p1', 'p2', 'p3'];

function reviewOf(over: { notes?: StoryboardNote[]; approvals?: StoryboardApproval[]; runState?: CreateRunState } = {}) {
  const setApproved = vi.fn();
  const actions: ReviewActions = {
    notes: over.notes ?? [],
    approvals: over.approvals ?? [],
    setNote: vi.fn(),
    writeNote: vi.fn(),
    removeNote: vi.fn(),
    setApproved,
    run: { state: over.runState ?? { kind: 'idle' }, kept: 0, start: vi.fn(), startScenes: vi.fn(), update: vi.fn(), clear: vi.fn() },
    restore: vi.fn(),
    deleteAll: vi.fn(),
  };
  const sent = () => setApproved.mock.calls.map(([versionId, frameId, isOn]) => `${versionId} ${frameId} ${isOn}`);
  return { review: boardReview(actions, 'v1'), sent };
}

describe('setAllApproved', () => {
  it('never approves a frame with a note of its own, also when it is asked for by id (AC-SR-004-4)', () => {
    const { review, sent } = reviewOf({ notes: [note('p2')] });
    review.setAllApproved(FRAMES, true);
    review.setAllApproved(['p2'], true);
    expect(sent()).toEqual(['v1 p1 true', 'v1 p3 true']);
  });

  it('does not count a note with only blanks, or one of another version', () => {
    const { review, sent } = reviewOf({ notes: [note('p1', '  \n'), note('p2', 'Bigger', 'v2')] });
    review.setAllApproved(FRAMES, true);
    expect(sent()).toEqual(['v1 p1 true', 'v1 p2 true', 'v1 p3 true']);
  });

  it('does not send a frame that is approved again', () => {
    const { review, sent } = reviewOf({ approvals: [approved('p2')] });
    review.setAllApproved(FRAMES, true);
    expect(sent()).toEqual(['v1 p1 true', 'v1 p3 true']);
  });

  it('takes back every approval, with or without a note', () => {
    const { review, sent } = reviewOf({ approvals: [approved('p1'), approved('p2')], notes: [note('p2')] });
    review.setAllApproved(FRAMES, false);
    expect(sent()).toEqual(['v1 p1 false', 'v1 p2 false']);
  });

  it.each([{ kind: 'saving', mode: 'update' }, { kind: 'asking', mode: 'update', startedAt: 0, answers: [] }] as const)('does nothing while $kind', (runState) => {
    const { review, sent } = reviewOf({ runState, approvals: [approved('p1')] });
    review.setAllApproved(FRAMES, true);
    review.setAllApproved(FRAMES, false);
    expect(sent()).toEqual([]);
  });
});

describe('setNote at the limit', () => {
  const full = Array.from({ length: 200 }, (_, index) => ({ id: `n-${index}`, scope: 'block' as const, target: `element:e${index}`, versionId: 'v1', text: 'Larger', at: '2026-12-22T10:00:00.000Z' }));

  it('starts no new note, and changes one that is there', () => {
    const setNote = vi.fn();
    const run = { state: { kind: 'idle' as const }, kept: 0, start: vi.fn(), startScenes: vi.fn(), update: vi.fn(), clear: vi.fn() };
    const review = boardReview({ notes: full, approvals: [], setNote, writeNote: vi.fn(), removeNote: vi.fn(), setApproved: vi.fn(), restore: vi.fn(), deleteAll: vi.fn(), run }, 'v1');
    review.setNote({ scope: 'block', target: 'element:new' }, 'Smaller');
    expect(setNote).not.toHaveBeenCalled();
    review.setNote({ scope: 'block', target: 'element:e0' }, '');
    expect(setNote).toHaveBeenCalledWith('v1', { scope: 'block', target: 'element:e0' }, '');
  });
});
