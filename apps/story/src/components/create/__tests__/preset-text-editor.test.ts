// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PresetTextEditor, type PresetTextEditorProps } from '../PresetTextEditor';

const PRESET = 'Line one\nLine two';
const props = (over: Partial<PresetTextEditorProps> = {}): PresetTextEditorProps => ({
  label: 'Style instructions',
  presetTitle: 'Business presentation',
  presetText: PRESET,
  ownText: undefined,
  loadError: null,
  onChange: () => {},
  ...over,
});
const show = (over: Partial<PresetTextEditorProps> = {}) => render(createElement(PresetTextEditor, props(over)));
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Style instructions' });
const reset = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Reset' });

afterEach(cleanup);

describe('the preset text editor', () => {
  it('starts with the preset text and says it is as in the preset', () => {
    show();
    expect(box().value).toBe(PRESET);
    expect(document.body.textContent).toContain('as in Business presentation');
    expect(reset().disabled).toBe(true);
  });

  it('reports the whole text after an edit, and shows Custom when given as own text', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const view = show({ onChange });
    await user.click(box());
    await user.keyboard('{Control>}{End}{/Control}\nLine three');
    expect(onChange).toHaveBeenLastCalledWith(`${PRESET}\nLine three`);
    view.rerender(createElement(PresetTextEditor, props({ onChange, ownText: `${PRESET}\nLine three` })));
    expect(document.body.textContent).toContain('Custom (from Business presentation)');
  });

  it('treats the preset text, and a blank text, as not custom', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    show({ onChange, ownText: `${PRESET} more` });
    await user.clear(box());
    expect(onChange).toHaveBeenLastCalledWith(undefined);
    expect(document.body.textContent).toContain("Empty: the preset's own instructions are used.");
    await user.click(box());
    await user.paste(PRESET);
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('resets to the preset text', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    show({ onChange, ownText: 'Mine' });
    expect(reset().disabled).toBe(false);
    await user.click(reset());
    expect(box().value).toBe(PRESET);
    expect(onChange).toHaveBeenLastCalledWith(undefined);
    expect(document.activeElement).toBe(box());
  });

  it('waits for the preset text, and shows a load error', () => {
    show({ presetText: null });
    expect(box().disabled).toBe(true);
    expect(document.body.textContent).toContain('Loading the instructions…');
    cleanup();
    show({ presetText: null, loadError: 'The presets could not be read.' });
    expect(document.body.textContent).toContain('The presets could not be read.');
  });

  it('is not custom after an edit and its undo, with the preset text as the browser reports it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    show({ onChange });
    await user.type(box(), 'x');
    expect(onChange).toHaveBeenLastCalledWith(`${PRESET}x`);
    await user.type(box(), '{Backspace}');
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('counts characters against the limit', () => {
    show();
    expect(document.body.textContent).toContain(`${PRESET.length} / 4000`);
    expect(box().maxLength).toBe(4000);
  });
});
