// @vitest-environment jsdom
import { cleanup, configure, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NOT_KEPT } from '../draft-words';
import { button, draftNow, draftScene, draftTitle, HEARD, showDraft } from './draft-host';
import { saidView, partOf } from './spoken-scenes';

// The default of one second is too short when all test files run at once.
configure({ asyncUtilTimeout: 5_000 });
vi.setConfig({ testTimeout: 30_000 });

const [ONE, TWO, THREE] = HEARD;
const field = () => screen.queryByRole<HTMLTextAreaElement>('textbox', { name: 'Correct the words' });
const texts = () => draftNow.state?.draft.texts;
const ID_ONE = 'r1:0-3';
const ID_TWO = 'r1:4-7';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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

  it('stay in the field while the author is in another window', async () => {
    const { user } = showDraft();
    await user.click(button(TWO)!);
    await user.type(field()!, ' Yes');
    fireEvent.blur(field()!);
    expect(field()?.value).toBe(`${TWO} Yes`);
    await user.keyboard('.{Enter}');
    expect(texts()).toEqual({ [ID_TWO]: `${TWO} Yes.` });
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

describe('leaving the field by a press on a button', () => {
  const footer = () => screen.getByRole('group', { name: 'Make scenes' });
  const said = () => [screen.queryByText(/^You corrected/)?.textContent ?? null, footer().textContent];

  it('moves nothing: what a correction leads to stands there while it is typed, and goes with Esc', async () => {
    const { user, onMake } = showDraft({ view: saidView({ r1: Array.from({ length: 80 }, () => 'We go on.').join(' ') }) });
    const before = said();
    await user.click(screen.getAllByRole('button', { name: 'We go on.' })[0]);
    await user.type(field()!, ' Purple storms rise.');
    const typed = said();
    expect(typed[0]).toMatch(/^You corrected 1 sentence\./);
    expect(typed[1]).toContain('Scene 1 has 81 sentences.');
    await user.keyboard('{Escape}');
    expect(said()).toEqual(before);

    await user.click(screen.getAllByRole('button', { name: 'We go on.' })[0]);
    await user.type(field()!, ' Purple storms rise.');
    await user.pointer({ keys: '[MouseLeft>]', target: button('Make 1 scene')! });
    expect(field()).toBeNull();
    expect(said()).toEqual(typed);
    await user.pointer('[/MouseLeft]');
    expect(onMake).toHaveBeenCalledOnce();
    expect(onMake.mock.calls[0][0][0].speech).toContain('Purple storms rise.');
  });

  it('shows in a blank field what comes back, with its room', async () => {
    const { user } = showDraft();
    await user.click(button(TWO)!);
    await user.clear(field()!);
    expect(field()?.placeholder).toBe(TWO);
  });

  it('says that the browser does not keep the draft once the pointer is up', async () => {
    const { user } = showDraft();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });
    await user.click(button(TWO)!);
    await user.type(field()!, ' Yes.');
    await user.pointer({ keys: '[MouseLeft>]', target: button('Make 2 scenes')! });
    expect(texts()).toEqual({ [ID_TWO]: `${TWO} Yes.` });
    expect(screen.queryByText(NOT_KEPT)).toBeNull();
    await user.pointer('[/MouseLeft]');
    expect(await screen.findByText(NOT_KEPT)).toBeTruthy();
    vi.restoreAllMocks();
    await user.type(draftTitle(1), 'A');
    expect(screen.queryByText(NOT_KEPT)).toBeNull();
  });
});
