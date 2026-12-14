// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_SCRIPT_WORDS } from '@/lib/narration';
import { NarrationPanel } from '../NarrationPanel';
import type { NarrationView } from '../narration-view';
import type { AnimationDraft } from '../use-animation-draft';
import type { NarrationState } from '../use-narration';
import type { SavedVoice } from '../use-saved-voice';

const voiceOf = (overrides: Partial<SavedVoice> = {}): SavedVoice => ({
  hasSound: false,
  sound: null,
  record: null,
  origin: {},
  isLoading: false,
  busy: false,
  problem: null,
  isLoadFailed: false,
  reload: vi.fn(),
  clearProblem: vi.fn(),
  transcribe: vi.fn(),
  matchAgain: vi.fn(),
  remove: vi.fn(),
  ...overrides,
});

const READY: NarrationView = {
  state: 'ready',
  segments: [
    { text: 'First one.', time: { startSeconds: 0.05, durationSeconds: 3.6 }, status: 'found' },
    { text: 'Second one.', time: { startSeconds: 3.65, durationSeconds: 2.04 }, status: 'weak' },
    { text: 'Third one.', time: { startSeconds: 5.69, durationSeconds: 1.23 }, status: 'missing' },
  ],
};

const stateOf = (overrides: Partial<NarrationState> = {}): NarrationState => ({
  name: 'my-script',
  text: 'First one. Second one. Third one.',
  setText: vi.fn(),
  speaker: 'Sulafat',
  setSpeaker: vi.fn(),
  saved: ['my-script', 'other'],
  step: 'idle',
  problem: null,
  voice: voiceOf({ hasSound: true, sound: { url: 'blob:x' }, origin: { source: 'generated', voice: 'Sulafat' } }),
  view: READY,
  open: vi.fn(async () => undefined),
  useLines: vi.fn(),
  isFromStory: false,
  follow: vi.fn(),
  keep: vi.fn(),
  makeVoice: vi.fn(async () => ({ kind: 'ready' as const })),
  findTimes: vi.fn(async () => ({ kind: 'ready' as const })),
  ...overrides,
});

const draftOf = (overrides: Partial<AnimationDraft> = {}): AnimationDraft => ({ phase: null, done: [], note: null, problem: null, run: vi.fn(async () => undefined), ...overrides });
const show = (narration: NarrationState, story: { name: string; lines: string[] } | null = null, more: { draft?: AnimationDraft; isBlocked?: boolean; hold?: string | null; pictures?: string | null } = {}) =>
  render(createElement(NarrationPanel, { narration, story, draft: draftOf(), isBlocked: false, hold: null, pictures: null, ...more }));
const draftButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Draft animation' });
const makeButton = () => screen.getByRole('button', { name: /^Make voice/ });

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('NarrationPanel', () => {
  it('AC-TXT-001-5: the row of a segment that was not heard says so, and cannot be clicked', () => {
    show(stateOf());
    const rows = screen.getAllByRole('listitem');
    expect(rows[2].textContent).toContain('not heard');
    expect(rows[2].textContent).not.toMatch(/5\.7|1\.2/);
    expect(rows[2].querySelector('button')).toBeNull();
    expect(rows[1].textContent).toContain('partly heard');
    expect(rows[0].textContent).toContain('0.1');
    expect(rows[0].textContent).toContain('3.6 s');
  });

  it('AC-TXT-001-7: a click sets the player 0.1 s before the start, not below 0, and plays', () => {
    show(stateOf());
    const player = document.querySelector('audio') as HTMLAudioElement;
    fireEvent.click(screen.getByRole('button', { name: /Second one/ }));
    expect(player.currentTime).toBeCloseTo(3.55, 5);
    expect(player.play).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /First one/ }));
    expect(player.currentTime).toBe(0);
    expect(player.play).toHaveBeenCalledTimes(2);
  });

  it('is named by its label for assistive technology', () => {
    show(stateOf());
    expect(screen.getByRole('list', { name: 'Speech segments' })).not.toBeNull();
    expect(screen.getByRole('textbox', { name: 'Script text' })).not.toBeNull();
    expect(screen.getByRole('combobox', { name: 'Voice' })).not.toBeNull();
  });

  it('shows the name of a script that is not saved yet, so that New script can be chosen', () => {
    const narration = stateOf({ name: 'uc-voice-001' });
    show(narration);
    const select = screen.getByRole('combobox', { name: 'Saved script' }) as HTMLSelectElement;
    expect(select.value).toBe('uc-voice-001');
    expect(select.selectedOptions[0].textContent).toBe('uc-voice-001 (not saved yet)');
    fireEvent.change(select, { target: { value: '' } });
    expect(narration.open).toHaveBeenCalledWith(null);
  });

  it('shows a saved name once, and New script without a name', () => {
    show(stateOf());
    const select = screen.getByRole('combobox', { name: 'Saved script' }) as HTMLSelectElement;
    expect([...select.options].map((option) => option.textContent)).toEqual(['New script', 'my-script', 'other']);
    expect(select.value).toBe('my-script');
    cleanup();
    show(stateOf({ name: null }));
    expect((screen.getByRole('combobox', { name: 'Saved script' }) as HTMLSelectElement).value).toBe('');
  });

  it('disables Make voice for a blank text, with the reason', () => {
    show(stateOf({ text: '  ', view: { state: 'none', segments: [] }, voice: voiceOf() }));
    expect((makeButton() as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Write or paste a script first.')).not.toBeNull();
    expect(makeButton().getAttribute('aria-describedby')).toBe(screen.getByText('Write or paste a script first.').id);
  });

  it('disables Make voice for a text that is too long, and says how long it may be', () => {
    show(stateOf({ text: Array.from({ length: MAX_SCRIPT_WORDS + 1 }, () => 'word').join(' ') }));
    expect((makeButton() as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/At most 360/)).not.toBeNull();
    expect(screen.getByText('361 words')).not.toBeNull();
  });

  it('presses Make voice for a good text, and says "again" when a voice exists', () => {
    const narration = stateOf();
    show(narration);
    fireEvent.click(screen.getByRole('button', { name: 'Make voice again' }));
    expect(narration.makeVoice).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['speaking', /Making the voice… This takes about a quarter of the speaking time\./],
    ['timing', /Finding the time of each segment…/],
  ] as const)('shows the progress of the step %s and stops the buttons', (step, text) => {
    show(stateOf({ step }));
    expect(screen.getByRole('status').textContent).toMatch(text);
    expect((makeButton() as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('combobox', { name: 'Saved script' }) as HTMLSelectElement).disabled).toBe(true);
  });

  it('says who the privacy line concerns, and who speaks', () => {
    show(stateOf());
    expect(screen.getByText(/Sends the text and the voice to Google/)).not.toBeNull();
    expect(screen.getByText('Voice: Sulafat · saved as my-script')).not.toBeNull();
  });

  it('says "Your recording" for an own recording', () => {
    show(stateOf({ voice: voiceOf({ hasSound: true, sound: { url: 'blob:x' } }) }));
    expect(screen.getByText('Your recording · saved as my-script')).not.toBeNull();
  });

  it('offers the lines of the open story only with an empty box', () => {
    const story = { name: 'uc-voice-001', lines: ['One.', 'Two.'] };
    const empty = stateOf({ name: null, text: '', view: { state: 'none', segments: [] }, voice: voiceOf() });
    show(empty, story);
    fireEvent.click(screen.getByRole('button', { name: 'Use the lines of “uc-voice-001”' }));
    expect(empty.useLines).toHaveBeenCalledWith('uc-voice-001', ['One.', 'Two.']);
    cleanup();

    show(stateOf({ text: 'Something.' }), story);
    expect(screen.queryByRole('button', { name: /Use the lines of/ })).toBeNull();
    cleanup();
    show(empty, null);
    expect(screen.queryByRole('button', { name: /Use the lines of/ })).toBeNull();
  });

  it('offers Find the times for a sound without words, and says that the text changed', () => {
    const untimed = stateOf({ view: { state: 'untimed', segments: [] } });
    show(untimed);
    expect(screen.getByText('The voice is saved, but its words have no times yet.')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Find the times' }));
    expect(untimed.findTimes).toHaveBeenCalledTimes(1);
    cleanup();
    show(stateOf({ view: { state: 'changed', segments: [] } }));
    expect(screen.getByText(/The text has changed since the voice was made/)).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Find the times' })).toBeNull();
  });

  it('offers Try again only when the saved voice could not be loaded', () => {
    const voice = voiceOf({ isLoadFailed: true, problem: 'The saved voice could not be read.' });
    show(stateOf({ voice, problem: voice.problem, view: { state: 'none', segments: [] } }));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(voice.reload).toHaveBeenCalledTimes(1);
    cleanup();
    show(stateOf({ problem: 'Google rejected the key.' }));
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('shows a problem as an alert, and opens a saved script', () => {
    const narration = stateOf({ problem: 'Google rejected the key.' });
    show(narration);
    expect(screen.getByRole('alert').textContent).toBe('Google rejected the key.');
    fireEvent.change(screen.getByRole('combobox', { name: 'Saved script' }), { target: { value: 'other' } });
    expect(narration.open).toHaveBeenCalledWith('other');
    fireEvent.change(screen.getByRole('combobox', { name: 'Saved script' }), { target: { value: '' } });
    expect(narration.open).toHaveBeenLastCalledWith(null);
  });

  describe('Draft animation', () => {
    it('drafts a good text, and says which model makes the pictures and who gets the text', () => {
      const draft = draftOf();
      show(stateOf(), null, { draft, pictures: 'Pictures by GPT-6.2 Sol' });
      fireEvent.click(draftButton());
      expect(draft.run).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Pictures by GPT-6.2 Sol')).not.toBeNull();
      expect(screen.getByText(/Draft animation also sends the text to the chosen model\./)).not.toBeNull();
    });

    it('is disabled with the reason of the script, while a voice is made, and while another model works', () => {
      show(stateOf({ text: ' ', view: { state: 'none', segments: [] }, voice: voiceOf() }));
      expect(draftButton().disabled).toBe(true);
      expect(draftButton().getAttribute('aria-describedby')).toBe(screen.getByText('Write or paste a script first.').id);
      cleanup();
      show(stateOf({ step: 'timing' }));
      expect(draftButton().disabled).toBe(true);
      cleanup();
      show(stateOf(), null, { isBlocked: true });
      expect(draftButton().disabled).toBe(true);
      expect((makeButton() as HTMLButtonElement).disabled).toBe(false);
    });

    it('says why it is held back, after the reason of the script', () => {
      show(stateOf(), null, { hold: 'Save the recording first.' });
      expect(draftButton().disabled).toBe(true);
      expect(draftButton().getAttribute('aria-describedby')).toBe(screen.getByText('Save the recording first.').id);
      expect((makeButton() as HTMLButtonElement).disabled).toBe(false);
      cleanup();
      show(stateOf({ text: ' ', view: { state: 'none', segments: [] }, voice: voiceOf() }), null, { hold: 'Save the recording first.' });
      expect(screen.queryByText('Save the recording first.')).toBeNull();
    });

    it('shows what is done and what runs, and lets nothing be changed meanwhile', () => {
      show(stateOf({ step: 'timing' }), null, { draft: draftOf({ phase: 'pictures', done: [{ phase: 'voice', seconds: 12 }, { phase: 'times', seconds: 0 }] }) });
      expect(screen.getAllByRole('status')).toHaveLength(1);
      expect([...screen.getByRole('list', { name: 'Steps of the draft' }).children].map((row) => row.textContent)).toEqual(['✓ Voice, 12 s', '✓ Time of each segment', '… Scenes and pictures']);
      expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Script text' }).disabled).toBe(true);
      expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Voice' }).disabled).toBe(true);
      expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Saved script' }).disabled).toBe(true);
      expect((makeButton() as HTMLButtonElement).disabled).toBe(true);
      expect(draftButton().disabled).toBe(true);
    });

    it('gives the note as status and the problem as alert, and the reason of the voice only once', () => {
      const draft = draftOf({ note: 'No voice: Google rejected the key. The draft uses estimated times.', problem: 'The model is busy.' });
      show(stateOf({ problem: 'Google rejected the key.' }), null, { draft });
      expect(screen.getByRole('status').textContent).toContain('estimated times');
      expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toEqual(['The model is busy.']);
    });
  });
});
