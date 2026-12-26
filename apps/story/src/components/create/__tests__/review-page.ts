import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { expect } from 'vitest';

/** Helpers for the tests of step 4's page, and *All* of step 3. */

async function openMenu(user: UserEvent, name: RegExp): Promise<void> {
  const button = await screen.findByRole('button', { name }, { timeout: 5_000 });
  if (button.getAttribute('aria-expanded') !== 'true') await user.click(button);
}

export const openVersions = (user: UserEvent): Promise<void> => openMenu(user, /^(Version |v\d+ · )\d+ of \d+/);

export const openUpdate = (user: UserEvent): Promise<void> => openMenu(user, /^Update storyboard · /);

/** Opens the update menu and presses *Start update*; the model call of the tests is a fake route. */
export async function startUpdate(user: UserEvent): Promise<void> {
  await openUpdate(user);
  await user.click(screen.getByRole('button', { name: 'Start update' }));
}

export async function pickVersion(user: UserEvent, versionId: string): Promise<void> {
  await openVersions(user);
  await user.selectOptions(screen.getByLabelText('Version'), versionId);
}

/** Opens a key frame by its label from the band of frames. */
export async function openFrame(user: UserEvent, label: string): Promise<void> {
  const band = await screen.findByRole('navigation', { name: 'Frames' }, { timeout: 5_000 });
  await user.click(within(band).getByRole('button', { name: new RegExp(`^Frame ${label.replace('.', '\\.')} `) }));
}

/** The field of the open note. */
export const noteField = (): HTMLTextAreaElement => screen.getByRole<HTMLTextAreaElement>('textbox', { name: /^Note on / });

/** Chooses how far the open note reaches. */
export async function applyTo(user: UserEvent, reach: 'This frame' | 'This scene' | 'Whole story'): Promise<void> {
  await user.click(within(screen.getByRole('group', { name: 'Applies to' })).getByRole('button', { name: reach }));
}

export async function openTab(user: UserEvent, name: 'Notes' | 'Script' | 'Motion' | 'Blocks' | 'Update'): Promise<void> {
  await user.click(await screen.findByRole('tab', { name }, { timeout: 5_000 }));
}

/** *All* in step 3, once its storyboard is loaded. */
export async function tickAll(user: UserEvent): Promise<void> {
  const all = await screen.findByRole<HTMLButtonElement>('button', { name: 'All' }, { timeout: 5_000 });
  await waitFor(() => expect(all.disabled).toBe(false));
  await user.click(all);
}
