import type { Project } from '@visual-flow/story-core';
import { describe, expect, it, vi } from 'vitest';
import type { StoryboardNote } from '@/lib/storyboard-doc';
import { addNote, withApproval, withNote } from '@/lib/storyboard-notes';
import { boardReview } from '../board-review';
import { boardStates, sceneSummary, stateWords, summaryWords } from '../frame-states';
import type { ReviewActions } from '../review-actions';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { PARCEL_ANSWER, PARCEL_PROJECT } from './parcel-versions';

const NOW = new Date('2026-12-22T10:00:00.000Z');
const PROJECT = PARCEL_PROJECT as Project;
const VIEW = storyboardView(PROJECT, sheetOfVersion(PROJECT, PARCEL_ANSWER));
const [warehouse, road] = VIEW.scenes;

function notesFixture(): StoryboardNote[] {
  const one = withNote([], 'v1', { scope: 'frame', target: 'p2' }, 'Bigger', NOW);
  const two = addNote(one, { id: 'n-part', versionId: 'v1', reach: { scope: 'frame', target: 'p2' }, on: { frameId: 'p2' }, text: 'Green' }, NOW);
  const scene = withNote(two, 'v1', { scope: 'scene', target: warehouse?.sceneId ?? '' }, 'Faster', NOW);
  const block = withNote(scene, 'v1', { scope: 'block', target: 'element:parcel' }, 'Blue', NOW);
  const story = withNote(block, 'v1', { scope: 'story' }, 'Calmer', NOW);
  return withNote(story, 'v2', { scope: 'frame', target: 'p3' }, 'Other version', NOW);
}

function reviewOf() {
  const actions: ReviewActions = {
    notes: notesFixture(),
    approvals: withApproval(withApproval([], 'v1', 'p1', true, NOW), 'v2', 'p4', true, NOW),
    setNote: vi.fn(),
    writeNote: vi.fn(),
    removeNote: vi.fn(),
    setApproved: vi.fn(),
    run: { state: { kind: 'idle' }, kept: 0, start: vi.fn(), startScenes: vi.fn(), update: vi.fn(), clear: vi.fn() },
    restore: vi.fn(),
    deleteAll: vi.fn(),
  };
  return boardReview(actions, 'v1');
}

describe('boardStates', () => {
  it('gives each frame its approval and its own notes of this version, and each scene its own', () => {
    const states = boardStates(VIEW, reviewOf());
    expect(Object.fromEntries(states.frames)).toEqual({
      p1: { isApproved: true, notes: 0 },
      p2: { isApproved: false, notes: 2 },
      p3: { isApproved: false, notes: 0 },
      p4: { isApproved: false, notes: 0 },
    });
    expect(states.sceneNotes.get(warehouse?.sceneId ?? '')).toBe(1);
    expect(states.sceneNotes.get(road?.sceneId ?? '')).toBe(0);
  });

  it('has no approvals and no notes without a review', () => {
    const states = boardStates(VIEW, undefined);
    expect([...states.frames.values()].every((state) => !state.isApproved && state.notes === 0)).toBe(true);
    expect([...states.sceneNotes.values()]).toEqual([0, 0]);
  });
});

describe('sceneSummary', () => {
  it('counts the notes of its frames and its own', () => {
    const states = boardStates(VIEW, reviewOf());
    expect(warehouse && sceneSummary(warehouse, states)).toEqual({ frames: 2, approved: 1, notes: 3, changed: 0, added: 0 });
    expect(road && sceneSummary(road, states)).toEqual({ frames: 2, approved: 0, notes: 0, changed: 0, added: 0 });
  });
});

describe('changes', () => {
  it('marks the frames it is given and counts them per scene, with the words of a folded one', () => {
    const states = boardStates(VIEW, reviewOf(), new Map([['p1', 'changed'], ['p2', 'new']]));
    expect([states.frames.get('p1')?.change, states.frames.get('p3')?.change]).toEqual(['changed', undefined]);
    expect(warehouse && summaryWords(sceneSummary(warehouse, states))).toBe('2 frames · 1 changed · 1 new · 1 approved · 3 notes');
    expect(road && summaryWords(sceneSummary(road, states))).toBe('2 frames');
  });
});

describe('stateWords', () => {
  it('names the state, or nothing', () => {
    expect(stateWords({ isApproved: false, notes: 0 })).toBe('');
    expect(stateWords({ isApproved: true, notes: 0 })).toBe('approved');
    expect(stateWords({ isApproved: false, notes: 1 })).toBe('1 note');
    expect(stateWords({ isApproved: false, notes: 2 })).toBe('2 notes');
  });

  it('puts a change first', () => {
    expect(stateWords({ isApproved: false, notes: 2, change: 'changed' })).toBe('changed, 2 notes');
    expect(stateWords({ isApproved: true, notes: 0, change: 'changed' })).toBe('changed, approved');
    expect(stateWords({ isApproved: false, notes: 0, change: 'new' })).toBe('new');
  });
});
