// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { button, draftTitle, showDraft, TWO_RECORDINGS } from './draft-host';
import { saidView } from './spoken-scenes';

const scenes = (count: number): StoryboardScene[] => Array.from({ length: count }, (_, index) => ({ id: `scene-${index}`, title: '', shows: '', speech: 'Words.' }));
const footer = () => screen.getByRole('group', { name: 'Make scenes' });
const alerts = () => screen.queryAllByRole('alert').map((item) => item.textContent);

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

it('says how much it makes, for several scenes and for one', async () => {
  const { user, onMake } = showDraft();
  expect(within(footer()).getByText('2 scenes · 17 words · 9 s')).toBeTruthy();
  expect(within(footer()).getByText('Nothing in the storyboard changes before this.')).toBeTruthy();
  await user.click(button('Make 2 scenes')!);
  expect(onMake.mock.calls[0][0]).toHaveLength(2);
  await user.click(button('Join with scene 1')!);
  expect(button('Make 1 scene')).not.toBeNull();
});

it('says where the scenes go in a story that has some', () => {
  const { again } = showDraft({ scenes: scenes(4) });
  expect(screen.getByText('Nothing in the storyboard changes before this. They come after the 4 scenes you have.')).toBeTruthy();
  again({ scenes: scenes(1) });
  expect(screen.getByText('Nothing in the storyboard changes before this. They come after the scene you have.')).toBeTruthy();
});

it('is off for a fault, which is said once, and on for a hint', () => {
  const fault = 'That makes 41 scenes with the 39 you have. A storyboard holds at most 40, so join some.';
  showDraft({ scenes: scenes(39), over: { message: fault } });
  expect(alerts()).toEqual([fault]);
  expect(button('Make 2 scenes')?.disabled).toBe(true);
  cleanup();
  showDraft({ view: saidView({ r1: Array.from({ length: 81 }, () => 'We go on.').join(' ') }) });
  expect(screen.getByText('Scene 1 has 81 sentences. Key frames can be made for at most 80 at a time, so start another scene in it.')).toBeTruthy();
  expect(alerts()).toEqual([]);
  expect(button('Make 1 scene')?.disabled).toBe(false);
});

it('is not there when no recording is used', async () => {
  const { user } = showDraft();
  await user.click(screen.getByRole('checkbox', { name: 'Use recording 1' }));
  await user.click(screen.getByRole('checkbox', { name: 'Use recording 2' }));
  expect(screen.queryByRole('group', { name: 'Make scenes' })).toBeNull();
  expect(screen.getByText('Tick the recordings to make scenes from.')).toBeTruthy();
});

it('is off while it works, keeps the focus near, and says why nothing was made', () => {
  const { again } = showDraft();
  button('Make 2 scenes')!.focus();
  again({ over: { isMaking: true } });
  expect(button('Making the scenes…')?.disabled).toBe(true);
  expect(document.activeElement).toBe(footer());
  expect([draftTitle(1), button('Move recording 1 down')!, button('Add files')!].map(({ disabled }) => disabled)).toEqual([true, true, true]);
  expect(button('Play scene 1')?.disabled).toBe(false);
  again({ over: { message: 'The recordings have changed.' } });
  expect(alerts()).toEqual(['The recordings have changed.']);
  expect(button('Make 2 scenes')?.disabled).toBe(false);
});

it('waits while the voice is read again', () => {
  showDraft({ view: TWO_RECORDINGS, isOutdated: true });
  expect(button('Make 2 scenes')?.disabled).toBe(true);
});
