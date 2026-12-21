// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Project } from '@visual-flow/story-core';
import { withNote } from '@/lib/storyboard-notes';
import { UpdateNotesPanel } from '../UpdateNotesPanel';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { PARCEL_NOTES, UPDATE_ANSWER, UPDATE_PROJECT, UPDATE_REASON, updateVersion } from './parcel-versions';

/** The reason the route keeps for a note the model ignored without listing it (`NO_REASON` of `storyboard-update.ts`). */
const NO_REASON = 'Not carried out, and the model gave no reason.';
const PROJECT = UPDATE_PROJECT as Project;
const VIEW = storyboardView(PROJECT, sheetOfVersion(PROJECT, UPDATE_ANSWER));

afterEach(cleanup);

describe('UpdateNotesPanel', () => {
  it('names the place of a note on a building block, by its name, or by the name in its id when the update removed it', () => {
    const notes = [
      ...withNote([], 'v1', { scope: 'block', target: 'element:parcel' }, 'Larger', new Date()),
      ...withNote([], 'v1', { scope: 'block', target: 'element:gone' }, 'Lost', new Date()),
      ...withNote([], 'v1', { scope: 'block', target: 'template:step-border' }, 'Not on top', new Date()),
    ];
    const version = updateVersion({ update: { notes, fixed: { frames: [], approved: [], keyVisuals: [] }, notApplied: [] } });
    render(createElement(UpdateNotesPanel, { version, view: VIEW }));
    const items = within(screen.getByRole('region', { name: 'Notes of this update' })).getAllByRole('listitem').map((item) => item.textContent);
    expect(items).toEqual([expect.stringContaining('Building block The parcel: “Larger”'), expect.stringContaining('Building block gone (not in this version): “Lost”'), expect.stringContaining('Building block step-border (not in this version): “Not on top”')]);
  });

  it('shows a note the model ignored without a reason as not applied, with the reason code gave', () => {
    const [frameNote, visualNote] = PARCEL_NOTES;
    const version = updateVersion({
      update: {
        notes: PARCEL_NOTES,
        fixed: { frames: ['p1', 'p2'], approved: ['p1', 'p2'], keyVisuals: ['warehouse'] },
        notApplied: [
          { noteId: frameNote?.id ?? '', partly: false, reason: NO_REASON },
          { noteId: visualNote?.id ?? '', partly: false, reason: UPDATE_REASON },
        ],
      },
    });
    render(createElement(UpdateNotesPanel, { version, view: VIEW }));
    const panel = screen.getByRole('region', { name: 'Notes of this update' });
    expect(within(panel).getByText('2 notes sent · 2 not applied')).toBeTruthy();
    const items = within(panel).getAllByRole('listitem').map((item) => item.textContent);
    expect(items).toEqual([
      `Frame 2.1 To the door: “Show a truck instead of the house.”Not applied: ${NO_REASON}`,
      `Key visual The parcel: “Make the parcel green.”Not applied: ${UPDATE_REASON}`,
    ]);
  });
});
