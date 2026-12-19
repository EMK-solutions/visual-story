// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PACE_PRESETS, STYLE_PRESETS } from '@/lib/guide-presets';
import { DEFAULT_STORYBOARD_SETTINGS, type StoryboardSettings } from '@/lib/storyboard-doc';
import { BriefStep } from '../BriefStep';
import { fakeApi, jsonResponse, type FakeRoute } from './fake-api';

const presets = (): FakeRoute => () =>
  jsonResponse({
    styles: STYLE_PRESETS.map((preset) => ({ ...preset, text: `Style text of ${preset.title}` })),
    paces: PACE_PRESETS.map((preset) => ({ ...preset, text: `Pace text of ${preset.title}` })),
  });
const models = (): FakeRoute => () =>
  jsonResponse({
    providers: [
      { id: 'anthropic', label: 'Anthropic', hasKey: true, defaultModel: 'claude-a', models: [{ id: 'claude-a', label: 'Claude A' }, { id: 'claude-b', label: 'Claude B' }] },
      { id: 'openai', label: 'OpenAI', hasKey: false, defaultModel: 'gpt-x', models: [{ id: 'gpt-x', label: 'GPT X' }] },
    ],
    defaultChoice: { provider: 'anthropic', model: 'claude-a' },
  });

let latest: StoryboardSettings = DEFAULT_STORYBOARD_SETTINGS;
function Harness({ initial }: { initial: StoryboardSettings }) {
  const [settings, setSettings] = useState(initial);
  latest = settings;
  return createElement(BriefStep, {
    settings,
    update: (change: (current: StoryboardSettings) => StoryboardSettings) => setSettings((current) => (latest = change(current))),
  });
}
const show = (initial: StoryboardSettings = DEFAULT_STORYBOARD_SETTINGS, routes: Record<string, FakeRoute> = {}) => {
  latest = initial;
  fakeApi({ 'GET /api/storyboard-presets': presets(), 'GET /api/models': models(), ...routes });
  return render(createElement(Harness, { initial }));
};
const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name: new RegExp(name) });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('step 1, brief and look', () => {
  it('writes the goal fields, limited to 300 characters', async () => {
    const user = userEvent.setup();
    show();
    const audience = screen.getByLabelText<HTMLInputElement>('Audience');
    expect(audience.maxLength).toBe(300);
    await user.type(audience, 'Leadership');
    await user.type(screen.getByLabelText('The one takeaway'), 'Payments');
    await user.type(screen.getByLabelText('What it is for'), 'Update');
    expect(latest.goal).toEqual({ audience: 'Leadership', takeaway: 'Payments', purpose: 'Update' });
  });

  it('shows the four styles and picks one', async () => {
    const user = userEvent.setup();
    show();
    for (const preset of STYLE_PRESETS) {
      expect(document.body.textContent).toContain(preset.title);
      expect(document.body.textContent).toContain(preset.description);
    }
    expect(radio('Business presentation').checked).toBe(true);
    await user.click(radio('Editorial'));
    expect(latest.style).toEqual({ presetId: 'editorial' });
  });

  it('customises a style with the real preset text and marks it custom', async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole('button', { name: 'Customise' }));
    const box = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Style instructions' });
    await waitFor(() => expect(box.value).toBe('Style text of Business presentation'));
    await user.click(box);
    await user.paste(' and more');
    expect(latest.style.text).toBe('Style text of Business presentation and more');
    expect(document.body.textContent).toContain('Custom (from Business presentation)');
  });

  it('asks before dropping own style text, and keeps it on cancel', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    show({ ...DEFAULT_STORYBOARD_SETTINGS, style: { presetId: 'editorial', text: 'Mine' } });
    await user.click(radio('Data story'));
    expect(confirm).toHaveBeenLastCalledWith('Your own instructions for Editorial will be dropped. Switch to Data story?');
    expect(latest.style).toEqual({ presetId: 'editorial', text: 'Mine' });
    await user.click(radio('Data story'));
    expect(latest.style).toEqual({ presetId: 'data-story' });
  });

  it('shows the pace row with Balanced chosen, and picks Lively', async () => {
    const user = userEvent.setup();
    show();
    const labels = PACE_PRESETS.map((preset) => preset.title);
    expect(labels).toEqual(['Calm', 'Balanced', 'Lively']);
    expect(radio('Balanced').checked).toBe(true);
    expect(document.body.textContent).toContain(PACE_PRESETS[1]?.description);
    await user.click(radio('Lively'));
    expect(latest.pace.presetId).toBe('lively');
  });

  it('keeps the pace instructions and the model under Advanced', async () => {
    const user = userEvent.setup();
    show();
    const box = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Pace instructions' });
    await waitFor(() => expect(box.value).toBe('Pace text of Balanced'));
    await user.click(box);
    await user.paste('!');
    expect(latest.pace.text).toBe('Pace text of Balanced!');
    expect(document.body.textContent).toContain('(custom)');

    const model = await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Model' });
    await waitFor(() => expect(model.value).toBe('claude-a'));
    expect(document.body.textContent).toContain('Default: anthropic · claude-a');
    await user.selectOptions(model, 'claude-b');
    expect(latest.model).toEqual({ provider: 'anthropic', model: 'claude-b' });
    await user.click(screen.getByRole('button', { name: 'Use the default model' }));
    expect(latest.model).toBeNull();
  });

  it('says when the saved model is not offered', async () => {
    show({ ...DEFAULT_STORYBOARD_SETTINGS, model: { provider: 'openai', model: 'gpt-x' } });
    expect(await screen.findByText('openai · gpt-x is not available; the default is used.')).toBeTruthy();
  });

  it('lists twelve fonts and picks one', async () => {
    const user = userEvent.setup();
    show();
    const font = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Font' });
    expect(font.options).toHaveLength(12);
    await user.selectOptions(font, 'lora');
    expect(latest.font).toBe('lora');
  });

  it('picks the colours', async () => {
    const user = userEvent.setup();
    show();
    await user.click(radio('Ocean'));
    expect(latest.themeId).toBe('ocean');
    await user.click(radio('Let the model choose'));
    expect(latest.themeId).toBe('model');
  });

  it('shows the frame as a disabled 16:9', () => {
    show();
    const frame = radio('16:9');
    expect(frame.checked).toBe(true);
    expect(frame.disabled).toBe(true);
    expect(document.body.textContent).toContain('Other shapes come later.');
  });

  it('shows a failing presets route inside Customise and keeps the rest working', async () => {
    const user = userEvent.setup();
    show(DEFAULT_STORYBOARD_SETTINGS, { 'GET /api/storyboard-presets': () => jsonResponse({ error: 'The presets could not be read.' }, 500) });
    await user.click(screen.getByRole('button', { name: 'Customise' }));
    const area = screen.getByRole('textbox', { name: 'Style instructions' }).parentElement as HTMLElement;
    expect(await within(area).findByText('The presets could not be read.')).toBeTruthy();
    await user.click(radio('Editorial'));
    expect(latest.style.presetId).toBe('editorial');
  });
});
