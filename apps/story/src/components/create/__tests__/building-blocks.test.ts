// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assembleKeyFrames, KEY_FRAMES_BLOCKS_FIXTURE, type Project } from '@visual-flow/story-core';
import type { StoryboardApproval, StoryboardNote } from '@/lib/storyboard-doc';
import { withApproval, withNote } from '@/lib/storyboard-notes';
import { BuildingBlocksPanel } from '../BuildingBlocksPanel';
import { boardReview } from '../board-review';
import type { ReviewActions } from '../review-actions';
import { sheetOfVersion, storyboardView, type StoryboardView } from '../storyboard-view';

const NOW = new Date('2026-12-20T10:00:00.000Z');
const project = assembleKeyFrames(KEY_FRAMES_BLOCKS_FIXTURE.answer, KEY_FRAMES_BLOCKS_FIXTURE.segments, 'steps').project as Project;
const view = storyboardView(project, sheetOfVersion(project, JSON.stringify(KEY_FRAMES_BLOCKS_FIXTURE.answer)));
const onFrame = vi.fn();

const held: { notes: StoryboardNote[] } = { notes: [] };

function Harness({ shown = view, withReview = true, initialNotes = [], approved = [] }: { shown?: StoryboardView; withReview?: boolean; initialNotes?: StoryboardNote[]; approved?: string[] }) {
  const [notes, setNotes] = useState<StoryboardNote[]>(initialNotes);
  const [approvals, setApprovals] = useState<StoryboardApproval[]>(() => approved.reduce<StoryboardApproval[]>((list, id) => withApproval(list, 'v1', id, true, NOW), []));
  held.notes = notes;
  const actions: ReviewActions = {
    notes,
    approvals,
    setNote: (version, place, text) => setNotes((list) => withNote(list, version, place, text, NOW)),
    writeNote: vi.fn(),
    removeNote: vi.fn(),
    setApproved: (version, frameId, value) => setApprovals((list) => withApproval(list, version, frameId, value, NOW)),
    run: { state: { kind: 'idle' }, kept: 0, start: vi.fn(), startScenes: vi.fn(), update: vi.fn(), clear: vi.fn() },
    restore: vi.fn(),
    deleteAll: vi.fn(),
  };
  return createElement(BuildingBlocksPanel, { project, view: shown, review: withReview ? boardReview(actions, 'v1') : undefined, onFrame });
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  onFrame.mockClear();
});

const tile = (name: string): HTMLElement => {
  const heading = within(screen.getByRole('region', { name: 'Building blocks' })).getAllByText(name).find((one) => one.tagName === 'P');
  return heading?.closest('li') as HTMLElement;
};

describe('BuildingBlocksPanel', () => {
  const block = (index: number): StoryboardNote => ({ id: `n-${index}`, scope: 'block', target: `element:other-${index}`, versionId: 'v1', text: 'Larger', at: NOW.toISOString() });
  const full = Array.from({ length: 200 }, (_, index) => block(index));

  it('takes no new note on a block at the limit, and says why', async () => {
    const user = userEvent.setup();
    render(createElement(Harness, { initialNotes: full }));
    await user.click(within(tile('pen')).getByRole('button', { name: 'Note' }));
    const field = within(tile('pen')).getByRole<HTMLTextAreaElement>('textbox', { name: 'Note on building block pen' });
    expect(field.disabled).toBe(true);
    expect(tile('pen').textContent).toContain('Version v1 has 200 notes, the most one update can take.');
  });

  it('still changes and clears a note of a block at the limit', async () => {
    const user = userEvent.setup();
    render(createElement(Harness, { initialNotes: [...full.slice(1), { ...block(0), target: 'element:pen' }] }));
    const field = () => within(tile('pen')).getByRole<HTMLTextAreaElement>('textbox', { name: 'Note on building block pen' });
    await user.type(field(), '!');
    expect(held.notes.find((note) => note.target === 'element:pen')?.text).toBe('Larger!');
    await user.clear(field());
    expect(held.notes).toHaveLength(199);
  });

  it('shows the groups in order, each tile with a close-up', () => {
    render(createElement(Harness));
    const panel = screen.getByRole('region', { name: 'Building blocks' });
    const groups = within(panel).getAllByRole('region');
    expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual(['Templates', 'Recurring elements', 'Drawings and icons']);
    const names = (group: HTMLElement) => within(group).getAllByRole('listitem').map((item) => item.querySelector('p')?.textContent);
    expect(groups.map(names)).toEqual([['step', 'ring'], ['Three steps to a hire'], ['pen', 'star']]);
    for (const name of ['step', 'ring', 'Three steps to a hire', 'pen', 'star']) expect(within(tile(name)).getByRole('img', { name: `Close-up of ${name}` })).toBeTruthy();
  });

  it('counts the copies of a template and opens the first frame of one', async () => {
    const user = userEvent.setup();
    render(createElement(Harness));
    const step = tile('step');
    expect(within(step).getByText('3 copies')).toBeTruthy();
    expect(within(step).getAllByRole('button').map((button) => button.textContent)).toEqual(['The brief step', 'call', 'offer', 'Note']);
    await user.click(within(step).getByRole('button', { name: 'call' }));
    expect(onFrame).toHaveBeenCalledWith('k1');
  });

  it('lists the frames of an element, opens one, and says Drawing for a drawing', async () => {
    const user = userEvent.setup();
    render(createElement(Harness));
    const heading = tile('Three steps to a hire');
    expect(within(heading).getAllByRole('button').map((button) => button.textContent)).toEqual(['1.1', '1.2', '1.3', 'Note']);
    await user.click(within(heading).getByRole('button', { name: '1.2' }));
    expect(onFrame).toHaveBeenCalledWith('k2');
    expect(within(tile('pen')).getByText('Drawing')).toBeTruthy();
  });

  it('writes a note on a template, with the button described by the tile name', async () => {
    const user = userEvent.setup();
    render(createElement(Harness));
    const note = within(tile('step')).getByRole('button', { name: 'Note' });
    expect(screen.getByRole('button', { name: 'Note', description: 'step' })).toBe(note);
    await user.click(note);
    await user.type(screen.getByRole('textbox', { name: 'Note on building block step' }), 'Larger');
    expect(held.notes).toEqual([expect.objectContaining({ scope: 'block', target: 'template:step', versionId: 'v1', text: 'Larger' })]);
  });

  it('warns with the approved frames a block reaches, for that block only', async () => {
    const user = userEvent.setup();
    render(createElement(Harness, { approved: ['k2'] }));
    await user.click(within(tile('ring')).getByRole('button', { name: 'Note' }));
    expect(within(tile('ring')).getByText('It is in the approved frame(s) 1.2, so an update cannot change its look. Take back approval to let it change.')).toBeTruthy();
    await user.click(within(tile('star')).getByRole('button', { name: 'Note' }));
    expect(tile('star').textContent).not.toContain('approved frame');
  });

  it('has no Note buttons and no older notes without a review', () => {
    render(createElement(Harness, { withReview: false }));
    expect(screen.queryByRole('button', { name: 'Note' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Older notes on key visuals' })).toBeNull();
  });

  it('gives a block whose id is over the note limit no Note button', () => {
    const [first] = view.blocks;
    if (first === undefined) throw new Error('no block');
    const long = { ...first, block: { ...first.block, id: `template:${'x'.repeat(201)}` } };
    render(createElement(Harness, { shown: { ...view, blocks: [long] } }));
    expect(screen.queryByRole('button', { name: 'Note' })).toBeNull();
  });

  it('lists a note written on a key visual before, and removes it', async () => {
    const user = userEvent.setup();
    const older = withNote([], 'v1', { scope: 'key-visual', target: 'brief-step' }, 'Green', NOW);
    render(createElement(Harness, { initialNotes: older }));
    const section = screen.getByRole('region', { name: 'Older notes on key visuals' });
    expect(within(section).getByText('The brief step: “Green”')).toBeTruthy();
    await user.click(within(section).getByRole('button', { name: 'Remove note' }));
    expect(held.notes).toEqual([]);
    expect(screen.queryByRole('region', { name: 'Older notes on key visuals' })).toBeNull();
  });

  it('says so when there are no blocks', () => {
    render(createElement(Harness, { shown: { ...view, blocks: [] } }));
    expect(screen.getByText('No building blocks in this storyboard.')).toBeTruthy();
  });
});
