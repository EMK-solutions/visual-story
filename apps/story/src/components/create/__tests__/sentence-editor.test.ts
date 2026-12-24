// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { button, draftNow, draftScene, HEARD, showDraft } from './draft-host';
import { partOf } from './spoken-scenes';

const [ONE, TWO, THREE] = HEARD;
const field = () => screen.queryByRole<HTMLTextAreaElement>('textbox', { name: 'Correct the words' });
const texts = () => draftNow.state?.draft.texts;
const ID_ONE = 'r1:0-3';
const ID_TWO = 'r1:4-7';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('the words of a sentence', () => {
  it('open in a field with the focus; Enter keeps them and gives the focus back', async () => {
    const { user } = showDraft();
    await user.click(button(TWO)!);
    expect(field()?.value).toBe(TWO);
    expect(document.activeElement).toBe(field());
    await user.clear(field()!);
    await user.type(field()!, 'Yellow taxes wait.{Enter}');
    expect(field()).toBeNull();
    expect(texts()).toEqual({ [ID_TWO]: 'Yellow taxes wait.' });
    expect(document.activeElement).toBe(button('Yellow taxes wait.'));
  });

  it('are kept when the field is left', async () => {
    const { user } = showDraft();
    await user.click(button(TWO)!);
    await user.type(field()!, ' Yes.');
    await user.tab();
    expect(field()).toBeNull();
    expect(texts()).toEqual({ [ID_TWO]: `${TWO} Yes.` });
    expect(document.activeElement).not.toBe(button(`${TWO} Yes.`));
  });

  it('stay as they were after Esc', async () => {
    const { user } = showDraft();
    await user.click(button(TWO)!);
    await user.type(field()!, ' Yes.{Escape}');
    expect(texts()).toEqual({});
    expect(document.activeElement).toBe(button(TWO));
  });

  it('stay one line, and blank brings back what was heard', async () => {
    const { user } = showDraft();
    await user.click(button(TWO)!);
    await user.clear(field()!);
    await user.paste('Yellow\r\ntaxis\n\n wait.');
    expect(field()?.value).toBe('Yellow taxis wait.');
    await user.keyboard('{Enter}');
    await user.click(button('Yellow taxis wait.')!);
    await user.clear(field()!);
    await user.keyboard('{Enter}');
    expect(texts()).toEqual({});
    expect(button(TWO)).not.toBeNull();
  });

  it('close with their changes when another sentence is opened', async () => {
    const { user } = showDraft();
    await user.click(button(ONE)!);
    await user.type(field()!, ' Yes.');
    await user.click(button(TWO)!);
    expect(field()?.value).toBe(TWO);
    expect(texts()).toEqual({ [ID_ONE]: `${ONE} Yes.` });
  });
});

describe('a correction', () => {
  it('stands over what was heard, which the other sentences do not say, and changes no sound', async () => {
    const { user, player } = showDraft();
    await user.click(button(TWO)!);
    await user.type(field()!, ' Yes.');
    expect(screen.getAllByText(/^Heard:/).map((item) => item.textContent)).toEqual([`Heard: ${TWO}`]);
    await user.keyboard('{Enter}');
    expect(screen.getAllByText(/^Heard:/).map((item) => item.textContent)).toEqual([`Heard: ${TWO}`]);
    expect(draftScene(1).textContent).toContain('9 words');
    await user.click(button(`Play: ${TWO} Yes.`)!);
    await user.click(button('Play scene 1')!);
    expect(vi.mocked(player.toggle).mock.calls.map(([, scenes]) => scenes)).toEqual([[[partOf('r1', 2, 4)]], [[partOf('r1', 0, 4)]]]);
  });

  it('is said to make words differ, one and several; another capital or a word that sounds alike does not', async () => {
    const { user } = showDraft();
    const correct = async (text: string, next: string) => {
      await user.click(button(text)!);
      await user.clear(field()!);
      await user.type(field()!, `${next}{Enter}`);
    };
    await correct(ONE, 'red apples grow here!');
    expect(screen.queryByText(/^You corrected/)).toBeNull();
    await correct('red apples grow here!', 'Red apple grows here.');
    expect(screen.queryByText(/^You corrected/)).toBeNull();
    await correct(TWO, 'Yellow buses wait outside.');
    expect(screen.getByText('You corrected 1 sentence. The sound stays as it is, so its scene will say that words differ.')).toBeTruthy();
    await correct(THREE, 'Seven pirates crossed the ocean.');
    expect(screen.getByText('You corrected 2 sentences. The sound stays as it is, so their scenes will say that words differ.')).toBeTruthy();
  });
});
