// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardApproval, StoryboardNote, StoryboardVersion } from '@/lib/storyboard-doc';
import { withApproval, withNote } from '@/lib/storyboard-notes';
import { ReviewStep } from '../ReviewStep';
import type { ReviewActions } from '../review-actions';
import type { CreateRunState } from '../use-create-run';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_SCENES, PARCEL_V1 } from './parcel-versions';

const NOW = new Date('2026-12-19T10:00:00.000Z');
const versionOf = (id: string, mode: StoryboardVersion['mode'], createdAt: string): StoryboardVersion => ({ ...PARCEL_V1, id, mode, createdAt, answerFile: `${id}.answer.json`, projectFile: `${id}.project.json` });
const V2 = versionOf('v2', 'storyboard', '2026-12-02T11:00:00.000Z');
const ANIMATED = versionOf('v3', 'animated', '2026-12-03T11:00:00.000Z');
const VERSION_URL = (id: string) => `GET /api/storyboards/${DOC_ID}/versions/${id}`;
const routes = {
  [VERSION_URL('v1')]: () => jsonResponse({ version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }),
  [VERSION_URL('v3')]: () => jsonResponse({ version: ANIMATED, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }),
};

/** What the harness holds after its last render. */
const held: { notes: StoryboardNote[]; approvals: StoryboardApproval[] } = { notes: [], approvals: [] };

interface HarnessProps {
  runState?: CreateRunState;
  initialNotes?: StoryboardNote[];
  versionId?: string;
}

function Harness({ runState = { kind: 'idle' }, initialNotes = [], versionId = 'v1' }: HarnessProps) {
  const [notes, setNotes] = useState<StoryboardNote[]>(initialNotes);
  const [approvals, setApprovals] = useState<StoryboardApproval[]>([]);
  held.notes = notes;
  held.approvals = approvals;
  const actions: ReviewActions = {
    notes,
    approvals,
    scenes: PARCEL_SCENES,
    setNote: (version, place, text) => setNotes((list) => withNote(list, version, place, text, NOW)),
    setApproved: (version, frameId, approved) => setApprovals((list) => withApproval(list, version, frameId, approved, NOW)),
    run: { state: runState, kept: 0, start: vi.fn(), update: vi.fn(), clear: vi.fn() },
    restore: vi.fn(),
  };
  return createElement(ReviewStep, {
    storyboardId: DOC_ID,
    versions: [PARCEL_V1, V2, ANIMATED],
    currentVersionId: 'v1',
    versionId,
    onView: () => {},
    outcome: null,
    onHideOutcome: () => {},
    actions,
    head: null,
  });
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  fakeApi(routes);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function showSheet(props: HarnessProps = {}) {
  render(createElement(Harness, props));
  await screen.findByRole('region', { name: 'Scene 1 · In the warehouse' }, { timeout: 5000 });
  return userEvent.setup();
}
const row = (id: string): HTMLElement => document.querySelector<HTMLElement>(`[data-snapshot-id="${id}"]`) as HTMLElement;
const approveOf = (id: string) => within(row(id)).getByRole('button', { name: 'Approve' });
const parcelCard = (): HTMLElement => within(screen.getByRole('region', { name: 'Building blocks' })).getByText('The parcel').closest('li') as HTMLElement;

describe('notes and approvals of a frame', () => {
  it('writes a frame note, which blocks Approve until it is removed', async () => {
    const user = await showSheet();
    const noteButton = within(row('p2')).getByRole('button', { name: 'Note' });
    expect(noteButton.getAttribute('aria-expanded')).toBe('false');
    await user.click(noteButton);
    expect(noteButton.getAttribute('aria-expanded')).toBe('true');
    await user.type(screen.getByRole('textbox', { name: 'Note on frame 1.2' }), 'Bigger parcel');
    expect(held.notes).toHaveLength(1);
    expect(held.notes[0]).toMatchObject({ scope: 'frame', target: 'p2', versionId: 'v1', text: 'Bigger parcel' });
    expect((approveOf('p2') as HTMLButtonElement).disabled).toBe(true);
    expect(within(row('p2')).getByText('Remove the note to approve this frame.')).toBeTruthy();
    await user.click(within(row('p2')).getByRole('button', { name: 'Remove note' }));
    expect(held.notes).toEqual([]);
    expect((approveOf('p2') as HTMLButtonElement).disabled).toBe(false);
    expect(within(row('p2')).queryByText('Remove the note to approve this frame.')).toBeNull();
  });

  it('approves a frame, hides its Note button, and unapproves it when pressed again', async () => {
    const user = await showSheet();
    await user.click(approveOf('p1'));
    expect(approveOf('p1').getAttribute('aria-pressed')).toBe('true');
    expect(within(row('p1')).getByText('✓ Approved')).toBeTruthy();
    expect(within(row('p1')).queryByRole('button', { name: 'Note' })).toBeNull();
    expect(held.approvals).toEqual([{ versionId: 'v1', frameId: 'p1', at: NOW.toISOString() }]);
    await user.click(approveOf('p1'));
    expect(approveOf('p1').getAttribute('aria-pressed')).toBe('false');
    expect(within(row('p1')).queryByText('✓ Approved')).toBeNull();
    expect(within(row('p1')).getByRole('button', { name: 'Note' })).toBeTruthy();
    expect(held.approvals).toEqual([]);
  });
});

describe('a note written over, and the names of the buttons', () => {
  const frameNote = withNote([], 'v1', { scope: 'frame', target: 'p2' }, 'Bigger', NOW);
  const visualNote = withNote([], 'v1', { scope: 'key-visual', target: 'parcel' }, 'Green', NOW);

  it('keeps an existing frame note open when its text is cleared, so the new text is the note', async () => {
    const user = await showSheet({ initialNotes: frameNote });
    const box = screen.getByRole('textbox', { name: 'Note on frame 1.2' });
    await user.clear(box);
    expect(held.notes).toEqual([]);
    await user.type(screen.getByRole('textbox', { name: 'Note on frame 1.2' }), 'Smaller');
    expect(held.notes).toEqual([expect.objectContaining({ scope: 'frame', target: 'p2', text: 'Smaller' })]);
  });

  it('keeps an existing building-block note open when its text is cleared, so the new text is the note', async () => {
    const blockNote = withNote([], 'v1', { scope: 'block', target: 'element:parcel' }, 'Green', NOW);
    const user = await showSheet({ initialNotes: blockNote });
    await user.clear(screen.getByRole('textbox', { name: 'Note on building block The parcel' }));
    await user.type(screen.getByRole('textbox', { name: 'Note on building block The parcel' }), 'Blue');
    expect(held.notes).toEqual([expect.objectContaining({ scope: 'block', target: 'element:parcel', text: 'Blue' })]);
  });

  it('lists an existing key-visual note under older notes, and removes it', async () => {
    const user = await showSheet({ initialNotes: visualNote });
    const older = screen.getByRole('region', { name: 'Older notes on key visuals' });
    expect(within(older).getByText('The parcel: “Green”')).toBeTruthy();
    await user.click(within(older).getByRole('button', { name: 'Remove note' }));
    expect(held.notes).toEqual([]);
    expect(screen.queryByRole('region', { name: 'Older notes on key visuals' })).toBeNull();
  });

  it('describes each Approve and Note button by its frame or building block', async () => {
    await showSheet();
    expect(screen.getByRole('button', { name: 'Approve', description: '1.2 A parcel leaves the shelf' })).toBe(approveOf('p2'));
    expect(screen.getByRole('button', { name: 'Note', description: '2.1 To the door' })).toBe(within(row('p3')).getByRole('button', { name: 'Note' }));
    expect(screen.getByRole('button', { name: 'Note', description: 'The parcel' })).toBe(within(parcelCard()).getByRole('button', { name: 'Note' }));
  });
});

describe('notes on a scene, a building block and the story', () => {
  it('writes a scene note on the project scene id', async () => {
    const user = await showSheet();
    await user.type(screen.getByRole('textbox', { name: 'Note on scene 2 · On the road' }), 'Faster');
    expect(held.notes).toHaveLength(1);
    expect(held.notes[0]).toMatchObject({ scope: 'scene', target: 'delivery', versionId: 'v1', text: 'Faster' });
  });

  it('writes a building-block note and warns when the block is in an approved frame', async () => {
    const user = await showSheet();
    await user.click(within(parcelCard()).getByRole('button', { name: 'Note' }));
    await user.type(screen.getByRole('textbox', { name: 'Note on building block The parcel' }), 'Green');
    expect(held.notes[0]).toMatchObject({ scope: 'block', target: 'element:parcel', versionId: 'v1', text: 'Green' });
    expect(parcelCard().textContent).not.toContain('approved frame');
    await user.click(approveOf('p2'));
    expect(within(parcelCard()).getByText('It is in the approved frame(s) 1.2, so an update cannot change its look. Unapprove them to let it change.')).toBeTruthy();
  });

  it('warns on a building-block tile in an approved frame only when the card has a note or its box is open', async () => {
    const user = await showSheet();
    await user.click(approveOf('p2'));
    expect(parcelCard().textContent).not.toContain('approved frame');
    await user.click(within(parcelCard()).getByRole('button', { name: 'Note' }));
    expect(parcelCard().textContent).toContain('It is in the approved frame(s) 1.2');
    await user.click(within(parcelCard()).getByRole('button', { name: 'Note' }));
    expect(parcelCard().textContent).not.toContain('approved frame');
    const warehouse = within(screen.getByRole('region', { name: 'Building blocks' })).getByText('The warehouse').closest('li') as HTMLElement;
    expect(warehouse.textContent).not.toContain('approved frame');
  });

  it('writes a story note without a target', async () => {
    const user = await showSheet();
    await user.type(screen.getByRole('textbox', { name: 'Note on the story' }), 'Calmer');
    expect(held.notes).toHaveLength(1);
    expect(held.notes[0]).toMatchObject({ scope: 'story', versionId: 'v1', text: 'Calmer' });
    expect(held.notes[0]?.target).toBeUndefined();
  });

  it('shows only the notes of the shown version', async () => {
    const other = withNote(withNote([], 'v2', { scope: 'frame', target: 'p2' }, 'On v2', NOW), 'v2', { scope: 'story' }, 'Story of v2', NOW);
    await showSheet({ initialNotes: other });
    expect(screen.queryByRole('textbox', { name: 'Note on frame 1.2' })).toBeNull();
    expect((screen.getByRole('textbox', { name: 'Note on the story' }) as HTMLTextAreaElement).value).toBe('');
    expect((approveOf('p2') as HTMLButtonElement).disabled).toBe(false);
  });

  it('keeps a long paste at 2 000 characters and says it was cut', async () => {
    const user = await showSheet();
    const box = screen.getByRole('textbox', { name: 'Note on the story' }) as HTMLTextAreaElement;
    await user.click(box);
    await user.paste('a'.repeat(2100));
    expect(box.value).toHaveLength(2000);
    expect(held.notes[0]?.text).toHaveLength(2000);
    expect(screen.getByText('The paste was cut at the limit of 2,000 characters: 100 characters were left out.')).toBeTruthy();
  });
});

describe('while a run is under way and in other views', () => {
  it('disables every note box and review button while the run asks', async () => {
    const notes = withNote([], 'v1', { scope: 'frame', target: 'p2' }, 'Bigger parcel', NOW);
    await showSheet({ runState: { kind: 'asking', mode: 'key-frames', startedAt: 0 }, initialNotes: notes });
    const boxes = screen.getAllByRole('textbox');
    expect(boxes.length).toBe(4);
    expect(boxes.every((box) => (box as HTMLTextAreaElement).disabled)).toBe(true);
    const buttons = ['Approve', 'Note', 'Remove note'].flatMap((name) => screen.getAllByRole('button', { name })) as HTMLButtonElement[];
    expect(buttons.length).toBeGreaterThan(4);
    expect(buttons.every((button) => button.disabled)).toBe(true);
  });

  it('shows marks and no controls in the grid', async () => {
    const notes = withNote([], 'v1', { scope: 'frame', target: 'p2' }, 'Bigger parcel', NOW);
    const user = await showSheet({ initialNotes: notes });
    await user.click(approveOf('p1'));
    await user.click(screen.getByRole('button', { name: 'Grid' }));
    const grid = screen.getByRole('list', { name: 'Key frames' });
    expect(within(grid).getAllByRole('img', { name: 'Approved' })).toHaveLength(1);
    expect(within(grid).getAllByRole('img', { name: 'Has a note' })).toHaveLength(1);
    expect(within(grid).queryByRole('button')).toBeNull();
    expect(within(grid).queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Note on the story' })).toBeNull();
  });

  it('leaves the rough play as it was when a space is typed in a note', async () => {
    const user = await showSheet();
    await user.click(screen.getByRole('button', { name: 'Rough play' }));
    const play = screen.getByRole('region', { name: 'Rough play' });
    expect(within(play).getByRole('button', { name: 'Play' })).toBeTruthy();
    await user.type(screen.getByRole('textbox', { name: 'Note on the story' }), ' ');
    expect(within(play).getByRole('button', { name: 'Play' })).toBeTruthy();
    expect(within(play).queryByRole('button', { name: 'Pause' })).toBeNull();
  });

  it('shows the animated line on an animated version, without notes', async () => {
    render(createElement(Harness, { versionId: 'v3' }));
    expect(await screen.findByText('Notes and updates are for storyboards. Make a new animated draft in step 3.')).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
  });
});

describe('without actions', () => {
  it('shows the P4 view with no Approve, Note or note boxes', async () => {
    render(
      createElement(ReviewStep, { storyboardId: DOC_ID, versions: [PARCEL_V1], currentVersionId: 'v1', versionId: 'v1', onView: () => {}, outcome: null, onHideOutcome: () => {}, head: null }),
    );
    await screen.findByRole('region', { name: 'Scene 1 · In the warehouse' }, { timeout: 5000 });
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Note' })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
