// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardApproval, StoryboardNote, StoryboardVersion } from '@/lib/storyboard-doc';
import { addNote, withApproval, withNote, type NoteReach } from '@/lib/storyboard-notes';
import { ReviewStep } from '../ReviewStep';
import type { CreateRunState } from '../use-create-run';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';
import { NOTED_NOW as NOW, useNoteState } from './note-state';
import { applyTo, noteField, openFrame, openTab } from './review-page';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_V1 } from './parcel-versions';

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
  initialApprovals?: StoryboardApproval[];
  versionId?: string;
}

function Harness({ runState, initialNotes, initialApprovals, versionId = 'v1' }: HarnessProps) {
  const actions = useNoteState({ notes: initialNotes, approvals: initialApprovals, runState });
  held.notes = [...actions.notes];
  held.approvals = [...actions.approvals];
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

async function show(props: HarnessProps = {}) {
  render(createElement(Harness, props));
  await screen.findByRole('navigation', { name: 'Frames' }, { timeout: 5000 });
  return userEvent.setup();
}
type User = Awaited<ReturnType<typeof show>>;
/** A frame from the band, then a tab of the panel. */
async function open(user: User, label: string, tab: 'Notes' | 'Blocks' = 'Notes') {
  await openFrame(user, label);
  await openTab(user, tab);
}
const approve = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Approve frame' });
const takeBack = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Take back approval' });
const box = (name: string) => screen.getByRole<HTMLTextAreaElement>('textbox', { name });
const tileName = (label: string) =>
  within(screen.getByRole('navigation', { name: 'Frames' })).getByRole('button', { name: new RegExp(`^Frame ${label.replace('.', '\\.')} `) }).getAttribute('aria-label');
const parcelCard = (): HTMLElement => within(screen.getByRole('region', { name: 'Building blocks' })).getByText('The parcel').closest('li') as HTMLElement;

describe('notes and approvals of a frame', () => {
  it('writes a frame note, which blocks Approve until it is removed', async () => {
    const user = await show();
    await open(user, '1.2');
    await user.type(box('Note on frame 1.2'), 'Bigger parcel');
    expect(held.notes).toHaveLength(1);
    expect(held.notes[0]).toMatchObject({ scope: 'frame', target: 'p2', versionId: 'v1', text: 'Bigger parcel' });
    expect(approve().disabled).toBe(true);
    expect(screen.getByText('Remove the note to approve this frame.')).toBeTruthy();
    expect(tileName('1.2')).toContain(', 1 note');
    await user.clear(box('Note on frame 1.2'));
    expect(held.notes).toEqual([]);
    expect(approve().disabled).toBe(false);
    expect(screen.queryByText('Remove the note to approve this frame.')).toBeNull();
  });

  it('approves a frame, says so once in place of its note box, and takes the approval back', async () => {
    const user = await show();
    await open(user, '1.1');
    await user.click(approve());
    expect(screen.getAllByText('✓ Approved. An update cannot change this frame.')).toHaveLength(1);
    expect(screen.queryByRole('textbox')).toBeNull();
    // The button pressed is gone.
    expect(document.activeElement).toBe(takeBack());
    expect(tileName('1.1')).toContain(', approved');
    expect(held.approvals).toEqual([{ versionId: 'v1', frameId: 'p1', at: NOW.toISOString() }]);
    await user.click(takeBack());
    expect(approve().disabled).toBe(false);
    expect(tileName('1.1')).not.toContain('approved');
    expect(box('Note on frame 1.1').disabled).toBe(false);
    expect(held.approvals).toEqual([]);
  });

  it('keeps the approval at the bottom while the note reaches further', async () => {
    const user = await show({ initialApprovals: withApproval([], 'v1', 'p2', true, NOW) });
    await open(user, '1.2');
    await applyTo(user, 'This scene');
    expect(noteField().disabled).toBe(false);
    expect(screen.getAllByText('✓ Approved. An update cannot change this frame.')).toHaveLength(1);
    await user.click(takeBack());
    expect(held.approvals).toEqual([]);
    expect(document.activeElement).toBe(approve());
  });

  it('lets an approval be taken back on a frame that also has a note', async () => {
    const notes = withNote([], 'v1', { scope: 'frame', target: 'p2' }, 'Bigger', NOW);
    const approvals = withApproval([], 'v1', 'p2', true, NOW);
    const user = await show({ initialNotes: notes, initialApprovals: approvals });
    await open(user, '1.2');
    expect(takeBack().disabled).toBe(false);
    expect(screen.queryByText('Remove the note to approve this frame.')).toBeNull();
    await user.click(takeBack());
    expect(held.approvals).toEqual([]);
    expect(approve().disabled).toBe(true);
  });
});

describe('a note written over, and the names of the buttons', () => {
  const frameNote = withNote([], 'v1', { scope: 'frame', target: 'p2' }, 'Bigger', NOW);
  const visualNote = withNote([], 'v1', { scope: 'key-visual', target: 'parcel' }, 'Green', NOW);

  it('keeps an existing frame note open when its text is cleared, so the new text is the note', async () => {
    const user = await show({ initialNotes: frameNote });
    await open(user, '1.2');
    await user.clear(box('Note on frame 1.2'));
    expect(held.notes).toEqual([]);
    await user.type(box('Note on frame 1.2'), 'Smaller');
    expect(held.notes).toEqual([expect.objectContaining({ scope: 'frame', target: 'p2', text: 'Smaller' })]);
  });

  it('keeps an existing building-block note open when its text is cleared, so the new text is the note', async () => {
    const blockNote = withNote([], 'v1', { scope: 'block', target: 'element:parcel' }, 'Green', NOW);
    const user = await show({ initialNotes: blockNote });
    await open(user, '1.2', 'Blocks');
    await user.clear(box('Note on building block The parcel'));
    await user.type(box('Note on building block The parcel'), 'Blue');
    expect(held.notes).toEqual([expect.objectContaining({ scope: 'block', target: 'element:parcel', text: 'Blue' })]);
  });

  it('lists an existing key-visual note under older notes, and removes it', async () => {
    const user = await show({ initialNotes: visualNote });
    await openTab(user, 'Blocks');
    const older = screen.getByRole('region', { name: 'Older notes on key visuals' });
    expect(within(older).getByText('The parcel: “Green”')).toBeTruthy();
    await user.click(within(older).getByRole('button', { name: 'Remove note' }));
    expect(held.notes).toEqual([]);
    expect(screen.queryByRole('region', { name: 'Older notes on key visuals' })).toBeNull();
  });

  it('names the frame by its note box and describes a Note button by its building block', async () => {
    const user = await show();
    await open(user, '2.1');
    expect(box('Note on frame 2.1')).toBeTruthy();
    expect(approve()).toBeTruthy();
    await openTab(user, 'Blocks');
    expect(screen.getByRole('button', { name: 'Note', description: 'The parcel' })).toBe(within(parcelCard()).getByRole('button', { name: 'Note' }));
  });
});

describe('notes on a scene, a building block and the story', () => {
  it('writes a scene note on the project scene id', async () => {
    const user = await show();
    await open(user, '2.1');
    await applyTo(user, 'This scene');
    await user.type(noteField(), 'Faster');
    expect(held.notes).toHaveLength(1);
    expect(held.notes[0]).toMatchObject({ scope: 'scene', target: 'delivery', versionId: 'v1', text: 'Faster' });
  });

  it('writes a building-block note and warns when the block is in an approved frame', async () => {
    const user = await show();
    await open(user, '1.2', 'Blocks');
    await user.click(within(parcelCard()).getByRole('button', { name: 'Note' }));
    await user.type(box('Note on building block The parcel'), 'Green');
    expect(held.notes[0]).toMatchObject({ scope: 'block', target: 'element:parcel', versionId: 'v1', text: 'Green' });
    expect(parcelCard().textContent).not.toContain('approved frame');
    await openTab(user, 'Notes');
    await user.click(approve());
    await openTab(user, 'Blocks');
    expect(within(parcelCard()).getByText('It is in the approved frame(s) 1.2, so an update cannot change its look. Take back approval to let it change.')).toBeTruthy();
  });

  it('warns on a building-block tile in an approved frame only when the card has a note or its box is open', async () => {
    const user = await show();
    await open(user, '1.2');
    await user.click(approve());
    await openTab(user, 'Blocks');
    expect(parcelCard().textContent).not.toContain('approved frame');
    await user.click(within(parcelCard()).getByRole('button', { name: 'Note' }));
    expect(parcelCard().textContent).toContain('It is in the approved frame(s) 1.2');
    await user.click(within(parcelCard()).getByRole('button', { name: 'Note' }));
    expect(parcelCard().textContent).not.toContain('approved frame');
    const warehouse = within(screen.getByRole('region', { name: 'Building blocks' })).getByText('The warehouse').closest('li') as HTMLElement;
    expect(warehouse.textContent).not.toContain('approved frame');
  });

  it('writes a story note without a target', async () => {
    const user = await show();
    await applyTo(user, 'Whole story');
    await user.type(noteField(), 'Calmer');
    expect(held.notes).toHaveLength(1);
    expect(held.notes[0]).toMatchObject({ scope: 'story', versionId: 'v1', text: 'Calmer' });
    expect(held.notes[0]?.target).toBeUndefined();
  });

  it('shows only the notes of the shown version', async () => {
    const other = withNote(withNote([], 'v2', { scope: 'frame', target: 'p2' }, 'On v2', NOW), 'v2', { scope: 'story' }, 'Story of v2', NOW);
    const user = await show({ initialNotes: other });
    await open(user, '1.2');
    expect(box('Note on frame 1.2').value).toBe('');
    await applyTo(user, 'Whole story');
    expect(noteField().value).toBe('');
    expect(held.notes).toEqual(other);
    expect(approve().disabled).toBe(false);
  });

  it('keeps a long paste at 2 000 characters and says it was cut', async () => {
    const user = await show();
    const story = noteField();
    await user.click(story);
    await user.paste('a'.repeat(2100));
    expect(story.value).toHaveLength(2000);
    expect(held.notes[0]?.text).toHaveLength(2000);
    expect(screen.getByText('The paste was cut at the limit of 2,000 characters: 100 characters were left out.')).toBeTruthy();
  });
});

describe('the notes that reach a frame', () => {
  const PARCEL = { frameId: 'p3', part: { kind: 'element', id: 'parcel' } } as const;
  const P3 = { scope: 'frame', target: 'p3' } as const;
  const noted = (list: StoryboardNote[], id: string, reach: NoteReach, on?: typeof PARCEL) => addNote(list, { id, versionId: 'v1', reach, text: `Text of ${id}`, ...(on ? { on } : {}) }, NOW);
  const items = () => screen.queryAllByRole('button', { name: /Text of / }).map((item) => item.textContent);
  const item = (id: string) => screen.getByRole('button', { name: new RegExp(`Text of ${id}$`) });
  const pinNames = () => screen.queryAllByRole('button', { name: /^Notes? \d/ }).map((pin) => pin.getAttribute('aria-label'));

  it('opens a note on its frame and part, with the cursor in its text', async () => {
    const user = await show({ initialNotes: noted([], 'story', { scope: 'story' }, PARCEL) });
    expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/^1\.1 /);
    await user.click(item('story'));
    expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/^2\.1 /);
    expect(screen.getByRole('button', { name: /^The parcel/, pressed: true })).toBeTruthy();
    expect(noteField().value).toBe('Text of story');
    expect(document.activeElement).toBe(noteField());
    expect(item('story').getAttribute('aria-current')).toBe('true');
  });

  it.each([
    ['frame', P3],
    ['scene', { scope: 'scene', target: 'delivery' }],
    ['story', { scope: 'story' }],
  ] as const)('shows, changes, moves and deletes an old note on the %s, which keeps its id', async (_, place) => {
    const old = withNote([], 'v1', place, 'Text of old', NOW);
    const user = await show({ initialNotes: old });
    await open(user, '2.1');
    await user.click(item('old'));
    await user.type(noteField(), 'er');
    expect(held.notes).toEqual([{ ...old[0], text: 'Text of older' }]);
    await applyTo(user, place.scope === 'story' ? 'This scene' : 'Whole story');
    expect(held.notes).toEqual([expect.objectContaining({ id: old[0]?.id, scope: place.scope === 'story' ? 'scene' : 'story', text: 'Text of older' })]);
    expect(noteField().value).toBe('Text of older');
    await user.click(screen.getByRole('button', { name: 'Delete note' }));
    expect(held.notes).toEqual([]);
  });

  it('gives a note one number in the list and on its pin, and closes the gap of a deleted one', async () => {
    const first = noted(noted([], 'one', P3), 'two', P3, PARCEL);
    const user = await show({ initialNotes: noted(first, 'three', { scope: 'story' }, PARCEL) });
    await open(user, '2.1');
    expect(items()).toEqual(['1Frame 2.1Text of one', '2The parcelText of two', '3The parcelText of three']);
    expect(pinNames()).toEqual(['Notes 2 and 3 on The parcel']);
    await user.click(item('one'));
    await user.click(screen.getByRole('button', { name: 'Delete note' }));
    expect(items()).toEqual(['1The parcelText of two', '2The parcelText of three']);
    expect(pinNames()).toEqual(['Notes 1 and 2 on The parcel']);
  });

  it('deletes a note whose frame is not in the version from the list, with the focus in the field', async () => {
    const lost = addNote([], { id: 'lost', versionId: 'v1', reach: { scope: 'story' }, on: { frameId: 'p9' }, text: 'Text of lost' }, NOW);
    const user = await show({ initialNotes: noted(lost, 'one', { scope: 'story' }, PARCEL) });
    expect(screen.getByText('frame not found')).toBeTruthy();
    expect(items()).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Delete note 1' }));
    expect(held.notes.map(({ id }) => id)).toEqual(['one']);
    expect(document.activeElement).toBe(noteField());
    expect(screen.queryByRole('button', { name: /^Delete note \d/ })).toBeNull();
  });

  it('says how to write one while there is none', async () => {
    await show();
    expect(screen.getByText(/^No notes on this frame yet\./)).toBeTruthy();
  });

  it('refuses a new note at the limit, and still changes the others', async () => {
    const full = Array.from({ length: 199 }).reduce<StoryboardNote[]>((list, _, index) => noted(list, `n-${index}`, { scope: 'frame', target: 'p4' }), noted([], 'one', P3));
    const user = await show({ initialNotes: full });
    await open(user, '1.1');
    expect(noteField().disabled).toBe(true);
    expect(screen.getByText(/^Version v1 has 200 notes/)).toBeTruthy();
    await open(user, '2.1');
    await user.type(noteField(), '!');
    expect(held.notes).toHaveLength(200);
    expect(held.notes[0]?.text).toBe('Text of one!');
  });
});

describe('while a run is under way and in other views', () => {
  it('disables every note box and review button while the run asks', async () => {
    const framed = withNote([], 'v1', { scope: 'frame', target: 'p2' }, 'Bigger parcel', NOW);
    const notes = withNote(framed, 'v1', { scope: 'key-visual', target: 'parcel' }, 'Green', NOW);
    const user = await show({ runState: { kind: 'asking', mode: 'key-frames', startedAt: 0 }, initialNotes: notes });
    await open(user, '1.2');
    const boxes = screen.getAllByRole<HTMLTextAreaElement>('textbox');
    expect(boxes).toHaveLength(1);
    expect(boxes.every((one) => one.disabled)).toBe(true);
    expect(approve().disabled).toBe(true);
    await openTab(user, 'Blocks');
    const buttons = ['Note', 'Remove note'].flatMap((name) => screen.getAllByRole<HTMLButtonElement>('button', { name }));
    expect(buttons.length).toBeGreaterThan(1);
    expect(buttons.every((button) => button.disabled)).toBe(true);
  });

  it('shows states and no controls under All', async () => {
    const notes = withNote([], 'v1', { scope: 'frame', target: 'p2' }, 'Bigger parcel', NOW);
    const user = await show({ initialNotes: notes });
    await open(user, '1.1');
    await user.click(approve());
    await user.click(screen.getByRole('button', { name: 'All' }));
    const grid = screen.getByRole('region', { name: 'All key frames' });
    expect(within(grid).getAllByRole('button', { name: /, approved$/ })).toHaveLength(1);
    expect(within(grid).getAllByRole('button', { name: /, 1 note$/ })).toHaveLength(1);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('shows the animated line on an animated version, without notes', async () => {
    render(createElement(Harness, { versionId: 'v3' }));
    expect(await screen.findByText('Notes and updates are for storyboards. Make a new animated draft in step 3.')).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Approve frame' })).toBeNull();
  });
});

describe('without actions', () => {
  it('shows the page with no Approve, Note or note boxes', async () => {
    render(
      createElement(ReviewStep, { storyboardId: DOC_ID, versions: [PARCEL_V1], currentVersionId: 'v1', versionId: 'v1', onView: () => {}, outcome: null, onHideOutcome: () => {}, head: null }),
    );
    const user = userEvent.setup();
    await openTab(user, 'Notes');
    expect(screen.getByText('Notes are off in this view.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Approve frame' })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    await openTab(user, 'Blocks');
    expect(screen.queryByRole('button', { name: 'Note' })).toBeNull();
  });
});
