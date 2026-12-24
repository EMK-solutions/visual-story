// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import { createElement, memo, type FunctionComponent } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DraftSentenceRowProps } from '../DraftSentenceRow';
import { button, draftNow, draftScene, draftSentences, draftTitle, HEARD, showDraft } from './draft-host';
import { partOf } from './spoken-scenes';

/** How often a row was drawn. */
const drawn = vi.hoisted(() => ({ rows: 0 }));
vi.mock('../DraftSentenceRow', async (original) => {
  const { DraftSentenceRow } = await original<typeof import('../DraftSentenceRow')>();
  const Row = (DraftSentenceRow as unknown as { type: FunctionComponent<DraftSentenceRowProps> }).type;
  const Counted = (props: DraftSentenceRowProps) => {
    drawn.rows += 1;
    return createElement(Row, props);
  };
  return { DraftSentenceRow: memo(Counted) };
});

const [ONE, TWO, THREE, FOUR] = HEARD;
const startAt = (text: string) => button(`Start a scene here: ${text}`);

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('scenes and sentences', () => {
  it('begin with one scene for each recording, with its name, times and words', () => {
    showDraft();
    expect(draftSentences()).toEqual([[ONE, TWO], [THREE, FOUR]]);
    expect(within(draftScene(1)).getAllByRole('listitem').map((item) => item.textContent)).toEqual([`Recording 1 · r1.mp4▶0:00${ONE}`, `▶0:02${TWO}Start a scene here`]);
    expect(within(draftScene(2)).getAllByRole('listitem').map((item) => item.textContent)).toEqual([`Recording 2 · r2.mp4▶0:00${THREE}`, `▶0:02${FOUR}Start a scene here`]);
    expect(within(draftScene(1)).getByText('4 s · 8 words')).toBeTruthy();
    expect(draftTitle(1).placeholder).toBe('Title');
  });

  it('are divided at a sentence, and the focus is in the new title', async () => {
    const { user } = showDraft();
    await user.click(startAt(TWO)!);
    expect(draftSentences()).toEqual([[ONE], [TWO], [THREE, FOUR]]);
    expect(document.activeElement).toBe(draftTitle(2));
    expect(startAt(TWO)).toBeNull();
  });

  it('are joined again, and the focus is on the button that took the place', async () => {
    const { user } = showDraft();
    expect(button('Join with scene 0')).toBeNull();
    await user.click(button('Join with scene 1')!);
    expect(draftSentences()).toEqual([[ONE, TWO, THREE, FOUR]]);
    expect(document.activeElement).toBe(startAt(THREE));
    expect(screen.getByText('Recording 2 · r2.mp4')).toBeTruthy();
    expect(button(/^Join/)).toBeNull();
    expect(startAt(ONE)).toBeNull();
  });

  it('have titles that stay after a new mount and a join', async () => {
    const { user, unmount } = showDraft();
    await user.type(draftTitle(2), 'The plan ');
    expect(draftTitle(2).value).toBe('The plan ');
    unmount();
    const again = showDraft();
    expect(draftTitle(2).value).toBe('The plan ');
    await again.user.click(button('Join with scene 1')!);
    await again.user.click(startAt(THREE)!);
    expect(draftTitle(2).value).toBe('The plan ');
  });

  it('go with their recording, and come back with it', async () => {
    const { user } = showDraft();
    await user.click(startAt(FOUR)!);
    await user.type(draftTitle(3), 'Clouds');
    await user.click(screen.getByRole('checkbox', { name: 'Use recording 2' }));
    expect(draftSentences()).toEqual([[ONE, TWO]]);
    await user.click(screen.getByRole('checkbox', { name: 'Use recording 2' }));
    expect(draftSentences()).toEqual([[ONE, TWO], [THREE], [FOUR]]);
    expect(draftTitle(3).value).toBe('Clouds');
  });

  it('are not drawn again for a letter in a title', async () => {
    const { user } = showDraft();
    draftTitle(1).focus();
    drawn.rows = 0;
    await user.keyboard('Why now');
    expect(draftNow.state?.draft.titles).toEqual({ 'r1:0-3': 'Why now' });
    expect(drawn.rows).toBe(0);
  });
});

describe('playing', () => {
  it('asks for exactly the sentence, the scene over two recordings, or the recording', async () => {
    const { user, player } = showDraft();
    await user.click(button('Join with scene 1')!);
    await user.click(button(`Play: ${TWO}`)!);
    await user.click(button('Play scene 1')!);
    await user.click(button('Play recording 2')!);
    expect(vi.mocked(player.toggle).mock.calls).toEqual([
      ['sentence r1:4-7', [[partOf('r1', 2, 4)]]],
      ['drafted r1:0-3', [[partOf('r1', 0, 4), partOf('r2', 0, 4.5)]]],
      ['recording r2', [[partOf('r2', 0, 4.5)]]],
    ]);
  });

  it('is stopped by the button that started it', async () => {
    const { user, player, again } = showDraft();
    again({ player: { target: 'sentence r1:4-7' } });
    await user.click(button(`Stop: ${TWO}`)!);
    expect(player.toggle).toHaveBeenCalledExactlyOnceWith('sentence r1:4-7', [[partOf('r1', 2, 4)]]);
    again({ player: { target: 'drafted r2:0-4' } });
    expect(button('Stop scene 2')).not.toBeNull();
    expect(player.stop).not.toHaveBeenCalled();
    await user.click(button('Join with scene 1')!);
    expect(player.stop).toHaveBeenCalledWith('drafted r2:0-4');
  });
});

it('only plays while the scenes are made', () => {
  showDraft({ over: { isMaking: true } });
  const enabled = screen.getAllByRole<HTMLButtonElement>('button').filter(({ disabled }) => !disabled).map((item) => item.getAttribute('aria-label') ?? item.textContent);
  expect(enabled.filter((name) => !/^(Play|Actions for|Back)/.test(name ?? ''))).toEqual([]);
  expect([draftTitle(1), ...screen.getAllByRole<HTMLInputElement>('checkbox')].map(({ disabled }) => disabled)).toEqual([true, true, true]);
});
