// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { ScenesStep } from '../ScenesStep';

const scene = (id: string, title: string, speech = ''): StoryboardScene => ({ id, title, shows: '', speech });
let latest: StoryboardScene[] = [];
function Harness({ initial }: { initial: StoryboardScene[] }) {
  const [scenes, setScenes] = useState(initial);
  latest = scenes;
  return createElement(ScenesStep, {
    scenes,
    update: (change: (current: StoryboardScene[]) => StoryboardScene[]) => setScenes((current) => (latest = change(current))),
    name: 'Q3',
    rename: () => undefined,
  });
}
const show = (initial: StoryboardScene[] = []) => {
  latest = initial;
  return render(createElement(Harness, { initial }));
};
const card = (n: number) => screen.getByRole('region', { name: `Scene ${n}` });
const title = (n: number) => within(card(n)).getByLabelText<HTMLInputElement>('Title');
const words = (count: number) => Array.from({ length: count }, () => 'word').join(' ');

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('step 2, scene cards', () => {
  it('shows the empty state and adds a scene with focus on its title', async () => {
    const user = userEvent.setup();
    show();
    expect(screen.getByText(/No scenes yet\./)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Add scene' }));
    expect(title(1).placeholder).toBe('Scene 1');
    expect(document.activeElement).toBe(title(1));
  });

  it('shows words, time, segments and totals', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One'), scene('scene-b', 'Two')]);
    await user.type(title(1), ' x');
    const speech = within(card(1)).getByLabelText('Speech');
    await user.click(speech);
    await user.paste('First one. Second one. Third one.');
    expect(card(1).textContent).toMatch(/6 words · ~\d+ s · 3 segments/);
    await user.click(within(card(1)).getByText('Show the segments'));
    expect(within(card(1)).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText(/^2 scenes · 6 words · ~/)).toBeTruthy();
  });

  it('shows the voice note above 360 words only', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One')]);
    const speech = within(card(1)).getByLabelText('Speech');
    await user.click(speech);
    await user.paste(words(360));
    expect(screen.queryByText(/a generated voice takes at most/)).toBeNull();
    await user.type(speech, ' more');
    expect(screen.getByText(/361 words: a generated voice takes at most 360/)).toBeTruthy();
  });

  it('lists speech lines that would be read as scene lines', () => {
    show([scene('scene-a', 'One', '# not a heading')]);
    expect(screen.getByText('Check the words')).toBeTruthy();
    expect(within(screen.getByText('Check the words').parentElement as HTMLElement).getAllByRole('listitem').map((item) => item.textContent).join(' ')).toContain('# not a heading');
  });

  it('duplicates, and moves with buttons and the live line', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One')]);
    await user.click(screen.getByRole('button', { name: 'Duplicate scene 1' }));
    expect(title(2).value).toBe('One (copy)');
    expect((screen.getByRole('button', { name: 'Move scene 1 up' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Move scene 2 down' }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Move scene 2 up' }));
    expect(title(1).value).toBe('One (copy)');
    expect(screen.getByText('Scene 2 moved to position 1.')).toBeTruthy();
  });

  it('moves with Alt+ArrowDown and keeps focus in the speech box', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One'), scene('scene-b', 'Two')]);
    await user.click(within(card(1)).getByLabelText('Speech'));
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(latest.map((item) => item.title)).toEqual(['Two', 'One']);
    expect(document.activeElement).toBe(within(card(2)).getByLabelText('Speech'));
  });

  it('asks before deleting a scene with words and focuses the next title', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    show([scene('scene-a', 'One', 'Some words'), scene('scene-b', 'Two')]);
    await user.click(screen.getByRole('button', { name: 'Delete scene 1' }));
    expect(latest).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Delete scene 1' }));
    expect(confirm).toHaveBeenCalledWith('Delete scene 1 "One"? Its words go with it.');
    expect(latest.map((item) => item.title)).toEqual(['Two']);
    expect(document.activeElement).toBe(title(1));
  });

  it('deletes an empty scene without asking', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm');
    show([scene('scene-a', '')]);
    await user.click(screen.getByRole('button', { name: 'Delete scene 1' }));
    expect(confirm).not.toHaveBeenCalled();
    expect(latest).toHaveLength(0);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add scene' }));
  });

  it('stops adding at 40 scenes', () => {
    show(Array.from({ length: 40 }, (_, index) => scene(`scene-${index}`, `S${index}`)));
    expect((screen.getByRole('button', { name: 'Add scene' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Duplicate scene 1' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('A storyboard holds at most 40 scenes.')).toBeTruthy();
  });

  it('limits the three fields', () => {
    show([scene('scene-a', 'One')]);
    expect(title(1).maxLength).toBe(200);
    expect(within(card(1)).getByLabelText<HTMLTextAreaElement>(/What it shows/).maxLength).toBe(3000);
    expect(within(card(1)).getByLabelText<HTMLTextAreaElement>('Speech').maxLength).toBe(20000);
  });
});

describe('step 2, long pastes', () => {
  it('cuts a speech at the limit and says how much was left out', async () => {
    const user = userEvent.setup();
    show([scene('scene-a', 'One')]);
    await user.click(within(card(1)).getByLabelText('Speech'));
    await user.paste('a'.repeat(20010));
    expect(latest[0]?.speech).toHaveLength(20000);
    expect(within(card(1)).getByRole('status').textContent).toContain('10 characters were left out');
    expect(within(card(1)).getByText('20,000 / 20,000')).toBeTruthy();
  });

  it('shows a counter only near the limit', () => {
    show([scene('scene-a', 'One', 'short'), scene('scene-b', 'x'.repeat(190))]);
    expect(within(card(1)).queryByText(/ \/ /)).toBeNull();
    expect(within(card(2)).getByText('190 / 200')).toBeTruthy();
  });
});
