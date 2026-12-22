import { screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

/** Helpers for the tests of step 4's page. */

async function openMenu(user: UserEvent, name: RegExp): Promise<void> {
  const button = await screen.findByRole('button', { name }, { timeout: 5_000 });
  if (button.getAttribute('aria-expanded') !== 'true') await user.click(button);
}

export const openVersions = (user: UserEvent): Promise<void> => openMenu(user, /^Version \d+ of \d+/);

export const openUpdate = (user: UserEvent): Promise<void> => openMenu(user, /^Update storyboard · /);

export async function pickVersion(user: UserEvent, versionId: string): Promise<void> {
  await openVersions(user);
  await user.selectOptions(screen.getByLabelText('Version'), versionId);
}
