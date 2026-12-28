// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PACE_PRESETS, STYLE_PRESETS } from '@/lib/guide-presets';
import { DEFAULT_STORYBOARD_SETTINGS, guideRequestOf, type StoryboardSettings } from '@/lib/storyboard-doc';
import type { StoryFormat } from '@/lib/story-format';
import { BriefStep } from '../BriefStep';
import type { StyleSampleProps } from '../StyleSample';
import { fakeApi, jsonResponse, type FakeRoute } from './fake-api';

/** Its drawing is tested in `style-sample.test.ts`. */
vi.mock('../StyleSample', () => ({
  StyleSample: ({ sample, theme, font }: StyleSampleProps) => createElement('div', { 'data-testid': 'sample', 'data-sample': sample.id, 'data-theme': theme, 'data-font': font }),
}));
const samples = () => screen.queryAllByTestId('sample').map(({ dataset }) => `${dataset.sample} ${dataset.theme} ${dataset.font}`);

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
    variants: null,
    settings,
    update: (change: (current: StoryboardSettings) => StoryboardSettings) => setSettings((current) => (latest = change(current))),
  });
}
const show = (initial: StoryboardSettings = DEFAULT_STORYBOARD_SETTINGS, routes: Record<string, FakeRoute> = {}) => {
  latest = initial;
  const api = fakeApi({ 'GET /api/storyboard-presets': presets(), 'GET /api/models': models(), ...routes });
  return { api, ...render(createElement(Harness, { initial })) };
};
type User = ReturnType<typeof userEvent.setup>;
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const press = (user: User, name: string) => user.click(button(name));
const text = () => document.body.textContent ?? '';
const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name: new RegExp(name) });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const OWN_STYLE: StoryboardSettings = { ...DEFAULT_STORYBOARD_SETTINGS, style: { presetId: 'editorial', text: 'Mine' } };
const GOAL = { audience: 'Board', takeaway: 'Payments first', purpose: 'A decision' };

describe('step 1, the page', () => {
  it('shows the choices only: no option is on the page at first (AC-SB-001-5)', () => {
    show({ ...DEFAULT_STORYBOARD_SETTINGS, goal: GOAL });
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.getByRole('heading', { level: 2, name: 'Brief' }).textContent).toBe('Brief');
    for (const value of Object.values(GOAL)) expect(text()).toContain(value);
    for (const name of ['Goal', 'Format: 16:9', 'Colours: Midnight', 'Font: Inter', 'Style: Business presentation', 'Pace: Balanced']) expect(screen.getByRole('region', { name })).toBeTruthy();
    expect(text()).toContain(STYLE_PRESETS[0]?.description);
    expect(text()).toContain(PACE_PRESETS[1]?.description);
  });

  it('changes only the format in Format, and closes it for another section', async () => {
    const user = userEvent.setup();
    show({ ...DEFAULT_STORYBOARD_SETTINGS, goal: GOAL });
    await press(user, 'Change format');
    await user.click(radio('Speaker right'));
    expect(latest).toEqual({ ...DEFAULT_STORYBOARD_SETTINGS, goal: GOAL, format: { shape: '16:9', staging: { kind: 'beside', side: 'right' } } });
    expect(text()).toContain('Your default look');
    await press(user, 'Change font');
    expect(button('Change format').getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('region', { name: 'Format: 16:9, speaker right' })).toBeTruthy();
  });

  it('has one section open at a time, and shows the new choice after Done', async () => {
    const user = userEvent.setup();
    show();
    await press(user, 'Change colours');
    expect(screen.getAllByRole('radio').every((item) => item.getAttribute('name') === 'theme')).toBe(true);
    await press(user, 'Change style');
    expect(document.activeElement).toBe(button('Done with style'));
    expect(screen.getAllByRole('radio').every((item) => item.getAttribute('name') === 'style')).toBe(true);
    expect(button('Change colours').getAttribute('aria-expanded')).toBe('false');
    await user.click(radio('Editorial'));
    await press(user, 'Done with style');
    expect(document.activeElement).toBe(button('Change style'));
    expect(screen.getByRole('region', { name: 'Style: Editorial' }).textContent).toContain(STYLE_PRESETS[2]?.description);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('works by keyboard alone', async () => {
    // user-event finds the radios of a group with CSS.escape, which jsdom lacks.
    vi.stubGlobal('CSS', { escape: String });
    const user = userEvent.setup();
    show();
    for (let tabs = 0; tabs < 10 && document.activeElement !== button('Change style'); tabs += 1) await user.tab();
    await user.keyboard('{Enter}');
    await user.tab();
    expect(document.activeElement).toBe(radio('Business presentation'));
    await user.keyboard('{ArrowDown}');
    expect(latest.style).toEqual({ presetId: 'explainer' });
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(button('Change style'));
    expect(screen.getByRole('region', { name: 'Style: Explainer' })).toBeTruthy();
  });
});

describe('step 1, goal', () => {
  it('is one line with Add a goal while blank, also when it holds spaces only', () => {
    show({ ...DEFAULT_STORYBOARD_SETTINGS, goal: { audience: '  ', takeaway: '', purpose: '' } });
    expect(button('Add a goal')).toBeTruthy();
    const goal = screen.getByRole('region', { name: 'Goal' });
    expect(goal.textContent).toContain('optional');
    expect(goal.querySelector('dl')).toBeNull();
  });

  it('writes the fields, in the order audience, purpose, takeaway, limited to 300 characters', async () => {
    const user = userEvent.setup();
    show();
    await press(user, 'Add a goal');
    const fields = screen.getAllByRole<HTMLInputElement>('textbox');
    expect(fields.map((field) => field.closest('label')?.textContent)).toEqual(['Audience', 'What it is for', 'The one takeaway']);
    expect(fields.map((field) => field.maxLength)).toEqual([300, 300, 300]);
    await user.type(screen.getByLabelText('Audience'), 'Leadership');
    await user.type(screen.getByLabelText('What it is for'), 'Update');
    await user.type(screen.getByLabelText('The one takeaway'), 'Payments');
    expect(latest.goal).toEqual({ audience: 'Leadership', takeaway: 'Payments', purpose: 'Update' });
    await press(user, 'Done with goal');
    expect([...document.querySelectorAll('dt')].map((term) => term.textContent)).toEqual(['Audience', 'What it is for', 'The one takeaway']);
    expect([...document.querySelectorAll('dd')].map((value) => value.textContent)).toEqual(['Leadership', 'Update', 'Payments']);
  });

  it('does not show a blank field', () => {
    show({ ...DEFAULT_STORYBOARD_SETTINGS, goal: { ...GOAL, purpose: ' ' } });
    expect([...document.querySelectorAll('dt')].map((term) => term.textContent)).toEqual(['Audience', 'The one takeaway']);
    expect(button('Change goal')).toBeTruthy();
  });

  it('leaves the request to the model as it was, whatever the order on the page', async () => {
    const user = userEvent.setup();
    show();
    await press(user, 'Add a goal');
    await user.type(screen.getByLabelText('Audience'), 'Board');
    await user.type(screen.getByLabelText('What it is for'), 'A decision');
    await user.type(screen.getByLabelText('The one takeaway'), 'Payments first');
    expect(JSON.stringify(guideRequestOf(latest))).toBe(
      '{"style":"business","pace":"by-content","goal":{"audience":"Board","takeaway":"Payments first","purpose":"A decision"},"theme":"midnight"}',
    );
  });
});

describe('step 1, style and pace', () => {
  it('shows the five styles and picks one', async () => {
    const user = userEvent.setup();
    show();
    await press(user, 'Change style');
    for (const preset of STYLE_PRESETS) {
      expect(text()).toContain(preset.title);
      expect(text()).toContain(preset.description);
    }
    expect(radio('Business presentation').checked).toBe(true);
    await user.click(radio('Editorial'));
    expect(latest.style).toEqual({ presetId: 'editorial' });
  });

  it('shows the three paces, Balanced chosen, and picks Lively', async () => {
    const user = userEvent.setup();
    show();
    await press(user, 'Change pace');
    expect(screen.getAllByRole<HTMLInputElement>('radio').map((item) => item.value)).toEqual(['calm', 'by-content', 'lively']);
    expect(radio('Balanced').checked).toBe(true);
    await user.click(radio('Lively'));
    expect(latest.pace).toEqual({ presetId: 'lively' });
  });

  it('edits the style instructions from the real preset text, marks them, and keeps them after Done', async () => {
    const user = userEvent.setup();
    show();
    await press(user, 'Change style');
    await press(user, 'Edit the style instructions');
    const box = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Style instructions' });
    await waitFor(() => expect(box.value).toBe('Style text of Business presentation'));
    await user.click(box);
    await user.paste(' and more');
    expect(latest.style.text).toBe('Style text of Business presentation and more');
    expect(radio('Business presentation').closest('label')?.textContent).toContain('Custom (from Business presentation)');
    await press(user, 'Done with style');
    const closed = screen.getByRole('region', { name: 'Style: Business presentation (custom)' });
    expect(closed.textContent).toContain('Your own instructions, based on Business presentation.');
    expect(closed.textContent).not.toContain(STYLE_PRESETS[0]?.description);
    await press(user, 'Change style');
    await press(user, 'Edit the style instructions');
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Style instructions' }).value).toBe('Style text of Business presentation and more');
  });

  it('keeps the instructions open when another style is chosen, and shows its text', async () => {
    const user = userEvent.setup();
    show();
    await press(user, 'Change style');
    await press(user, 'Edit the style instructions');
    await user.click(radio('Editorial'));
    const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Style instructions' });
    await waitFor(() => expect(box.value).toBe('Style text of Editorial'));
  });

  it('edits the pace instructions in Pace', async () => {
    const user = userEvent.setup();
    show();
    await press(user, 'Change pace');
    await press(user, 'Edit the pace instructions');
    const box = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Pace instructions' });
    await waitFor(() => expect(box.value).toBe('Pace text of Balanced'));
    await user.click(box);
    await user.paste('!');
    expect(latest.pace).toEqual({ presetId: 'by-content', text: 'Pace text of Balanced!' });
    expect(radio('Balanced').closest('label')?.textContent).toContain('Custom (from Balanced)');
    await press(user, 'Done with pace');
    expect(screen.getByRole('region', { name: 'Pace: Balanced (custom)' }).textContent).toContain('Your own instructions, based on Balanced.');
  });

  it('asks before dropping own style text, and keeps it on cancel', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    show(OWN_STYLE);
    await press(user, 'Change style');
    await user.click(radio('Data story'));
    expect(confirm).toHaveBeenLastCalledWith('Your own instructions for Editorial will be dropped. Switch to Data story?');
    expect(latest.style).toEqual({ presetId: 'editorial', text: 'Mine' });
    await user.click(radio('Data story'));
    expect(latest.style).toEqual({ presetId: 'data-story' });
  });

  it('asks before dropping own pace text', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    show({ ...DEFAULT_STORYBOARD_SETTINGS, pace: { presetId: 'calm', text: 'Slow' } });
    await press(user, 'Change pace');
    await user.click(radio('Lively'));
    expect(confirm).toHaveBeenLastCalledWith('Your own instructions for Calm will be dropped. Switch to Lively?');
    expect(latest.pace).toEqual({ presetId: 'calm', text: 'Slow' });
  });

  it('shows a failing presets route with the instructions and keeps the rest working', async () => {
    const user = userEvent.setup();
    show(DEFAULT_STORYBOARD_SETTINGS, { 'GET /api/storyboard-presets': () => jsonResponse({ error: 'The presets could not be read.' }, 500) });
    await press(user, 'Change style');
    await press(user, 'Edit the style instructions');
    const area = screen.getByRole('textbox', { name: 'Style instructions' }).parentElement as HTMLElement;
    expect(await within(area).findByText('The presets could not be read.')).toBeTruthy();
    await user.click(radio('Editorial'));
    expect(latest.style.presetId).toBe('editorial');
  });
});

describe('step 1, colours and font', () => {
  it('picks the colours; for the choice of the model it shows no theme', async () => {
    const user = userEvent.setup();
    show();
    expect(samples()).toEqual(['colours-words midnight inter', 'colours-flow midnight inter']);
    await press(user, 'Change colours');
    await user.click(radio('Ocean'));
    expect(latest.themeId).toBe('ocean');
    await user.click(radio('Let the model choose'));
    expect(latest.themeId).toBe('model');
    await press(user, 'Done with colours');
    const closed = screen.getByRole('region', { name: 'Colours: chosen by the model' });
    expect(closed.textContent).toContain('The model picks colours that suit the story. You see them with the first key frames.');
    expect(samples()).toEqual([]);
    await press(user, 'Change colours');
    await user.click(radio('Forest'));
    await press(user, 'Done with colours');
    expect(screen.getByRole('region', { name: 'Colours: Forest' })).toBeTruthy();
    expect(samples()).toEqual(['colours-words forest inter', 'colours-flow forest inter']);
    await press(user, 'Change font');
    await user.click(radio('Lora'));
    expect(samples()).toEqual(['colours-words forest lora', 'colours-flow forest lora']);
  });

  it('shows a sample per style in the chosen colours, only while Style is open', async () => {
    const user = userEvent.setup();
    show({ ...DEFAULT_STORYBOARD_SETTINGS, themeId: 'ocean', font: 'lora' });
    await press(user, 'Change style');
    const styles = within(screen.getByRole('region', { name: 'Style: Business presentation' })).getAllByTestId('sample');
    expect(styles.map(({ dataset }) => `${dataset.sample} ${dataset.theme} ${dataset.font}`)).toEqual(['style-business ocean lora', 'style-explainer ocean lora', 'style-editorial ocean lora', 'style-data ocean lora', 'style-freestyle ocean lora']);
    expect(text()).not.toContain('Shown in Midnight.');
    await press(user, 'Done with style');
    expect(samples()).toHaveLength(2);
  });

  it('says which colours the style samples have when the model picks them', async () => {
    const user = userEvent.setup();
    show({ ...DEFAULT_STORYBOARD_SETTINGS, themeId: 'model' });
    await press(user, 'Change style');
    expect(samples()).toHaveLength(5);
    expect(text()).toContain('Shown in Midnight. The model picks the colours.');
  });

  it('shows seven fonts, all twelve, and fewer again', async () => {
    const user = userEvent.setup();
    show();
    await press(user, 'Change font');
    expect(screen.getAllByRole<HTMLInputElement>('radio').map((item) => item.value)).toEqual(['inter', 'ibm-plex-sans', 'manrope', 'montserrat', 'source-serif-4', 'lora', 'jetbrains-mono']);
    const toggle = button('Show all 12 fonts');
    await user.click(toggle);
    expect(screen.getAllByRole('radio')).toHaveLength(12);
    expect(button('Show fewer fonts')).toBe(toggle);
    await user.click(toggle);
    expect(screen.getAllByRole('radio')).toHaveLength(7);
  });

  it('draws the sample in the chosen font, without italic', async () => {
    const user = userEvent.setup();
    const { container } = show();
    await press(user, 'Change font');
    expect(radio('Lora').closest('label')?.style.fontFamily).toContain('Lora Variable');
    await user.click(radio('Lora'));
    expect(latest.font).toBe('lora');
    expect(container.querySelector('em, i')).toBeNull();
    await press(user, 'Done with font');
    expect(screen.getByTestId('font-sample').style.fontFamily).toContain('Lora Variable');
    expect(text()).not.toMatch(/italic/i);
    expect(container.querySelector('em, i, .italic')).toBeNull();
  });

  it('shows the chosen font among the first ones', async () => {
    const user = userEvent.setup();
    show({ ...DEFAULT_STORYBOARD_SETTINGS, font: 'roboto' });
    await press(user, 'Change font');
    expect(screen.getAllByRole<HTMLInputElement>('radio').map((item) => item.value).slice(0, 3)).toEqual(['inter', 'roboto', 'ibm-plex-sans']);
    expect(radio('Roboto').checked).toBe(true);
  });
});

describe('step 1, default look', () => {
  const OWN_BOTH: StoryboardSettings = { ...OWN_STYLE, goal: GOAL, pace: { presetId: 'calm', text: 'Slow' } };

  it('is what a new storyboard has; a goal or a model changes nothing', () => {
    show({ ...DEFAULT_STORYBOARD_SETTINGS, goal: GOAL, model: { provider: 'anthropic', model: 'claude-b' } });
    expect(text()).toContain('Your default look');
    expect(screen.queryByRole('button', { name: 'Back to default' })).toBeNull();
  });

  it('says when it was changed, and goes back without a question', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm');
    show();
    await press(user, 'Change font');
    await user.click(radio('Lora'));
    expect(text()).toContain('Changed for this storyboard');
    expect(text()).not.toContain('Your default look');
    await press(user, 'Back to default');
    expect(confirm).not.toHaveBeenCalled();
    expect(latest).toEqual(DEFAULT_STORYBOARD_SETTINGS);
    expect(text()).toContain('Your default look');
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Look' }));
    // The button went away: the heading that took the focus shows it.
    expect(screen.getByRole('heading', { name: 'Look' }).className).toContain('focus-visible:ring-2');
  });

  it('asks before own instructions go: cancel keeps everything, yes drops them', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const format: StoryFormat = { shape: '9:16', staging: { kind: 'over', corner: 'bottom-left' } };
    const own = { ...OWN_BOTH, format };
    show(own);
    await press(user, 'Change style');
    await press(user, 'Back to default');
    expect(confirm).toHaveBeenLastCalledWith('Your own style and pace instructions will be dropped. Go back to the default look?');
    expect(latest).toEqual(own);
    expect(button('Done with style')).toBeTruthy();
    await press(user, 'Back to default');
    expect(latest).toEqual({ ...DEFAULT_STORYBOARD_SETTINGS, goal: GOAL, format });
    expect(button('Change style')).toBeTruthy();
  });
});

describe('step 1, Advanced', () => {
  it('asks for the models only when it opens, and picks one', async () => {
    const user = userEvent.setup();
    const { api } = show();
    await waitFor(() => expect(api.calls.some((call) => call.path === '/api/storyboard-presets')).toBe(true));
    expect(api.calls.some((call) => call.path === '/api/models')).toBe(false);
    expect(button('Advanced').getAttribute('aria-expanded')).toBe('false');
    await press(user, 'Advanced');
    const model = await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Model' });
    await waitFor(() => expect(model.value).toBe('claude-a'));
    expect(text()).toContain('Default: anthropic · claude-a');
    await user.selectOptions(model, 'claude-b');
    expect(latest.model).toEqual({ provider: 'anthropic', model: 'claude-b' });
    await press(user, 'Use the default model');
    expect(latest.model).toBeNull();
    expect(document.activeElement).toBe(button('Advanced'));
    await user.keyboard('{Escape}');
    expect(button('Advanced').getAttribute('aria-expanded')).toBe('false');
  });

  it('says when the saved model is not offered', async () => {
    const user = userEvent.setup();
    show({ ...DEFAULT_STORYBOARD_SETTINGS, model: { provider: 'openai', model: 'gpt-x' } });
    await press(user, 'Advanced');
    expect(await screen.findByText('openai · gpt-x is not available; the default is used.')).toBeTruthy();
  });
});
