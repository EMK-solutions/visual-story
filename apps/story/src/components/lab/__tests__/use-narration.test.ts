// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceRecord } from '@/lib/voice-record';
import type { SavedVoice } from '../use-saved-voice';
import { useNarration, type VoiceOutcome } from '../use-narration';

const api = vi.hoisted(() => ({
  fetchVoice: vi.fn(),
  fetchVoiceSound: vi.fn(),
  saveVoiceSound: vi.fn(),
  saveVoiceLines: vi.fn(),
  transcribeVoice: vi.fn(),
  deleteVoice: vi.fn(),
  speakScript: vi.fn(),
  fetchScriptNames: vi.fn(),
  fetchScript: vi.fn(),
}));
vi.mock('../voice-api', () => api);
vi.mock('../lab-api', () => ({ fetchScriptNames: api.fetchScriptNames, fetchScript: api.fetchScript }));

const TEXT = 'Alpha beta gamma. Delta epsilon zeta.';
const recordOf = (lines: string[]): VoiceRecord => ({ service: 'test', lines, transcript: { words: [{ text: 'Alpha', startSeconds: 0, endSeconds: 1 }], durationSeconds: 2 } });

/** The story of the lab: it holds no voice unless a test gives it one. */
function storyVoice(overrides: Partial<SavedVoice> = {}): SavedVoice {
  return {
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
  };
}

type Story = { name: string | null; voice: SavedVoice };
const NO_STORY: Story = { name: null, voice: storyVoice() };
/** What the server holds, by name. */
let disk: Map<string, { generated: boolean; transcribed: boolean }>;

beforeEach(() => {
  disk = new Map();
  let made = 0;
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => `blob:${(made += 1)}`, revokeObjectURL: () => undefined }));
  Object.values(api).forEach((fn) => fn.mockReset());
  api.fetchScriptNames.mockImplementation(async (kind = 'script') => (kind === 'narration' ? ['old-script'] : ['uc-voice-001']));
  api.fetchScript.mockResolvedValue('Saved text.');
  api.fetchVoice.mockImplementation(async (name: string) => {
    const saved = disk.get(name);
    if (!saved) return { hasSound: false, record: null, origin: {} };
    return { hasSound: true, record: saved.transcribed ? recordOf(['Alpha beta gamma.', 'Delta epsilon zeta.']) : null, origin: saved.generated ? { source: 'generated', voice: 'Sulafat' } : {} };
  });
  api.fetchVoiceSound.mockResolvedValue(new Blob(['sound']));
  api.speakScript.mockImplementation(async (request: { name: string }) => {
    disk.set(request.name, { generated: true, transcribed: false });
    return 'made';
  });
  api.transcribeVoice.mockImplementation(async (name: string) => {
    const entry = disk.get(name);
    if (entry) entry.transcribed = true;
    return recordOf(['Alpha beta gamma.', 'Delta epsilon zeta.']);
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const render = (story = NO_STORY) => renderHook((props: { story: Story }) => useNarration(props.story), { initialProps: { story } });
const callsOf = () => [...api.speakScript.mock.invocationCallOrder.map((order) => ({ order, name: 'speak' })), ...api.transcribeVoice.mock.invocationCallOrder.map((order) => ({ order, name: 'transcribe' }))].sort((a, b) => a.order - b.order).map((call) => call.name);

describe('useNarration', () => {
  it('lists the saved scripts', async () => {
    const { result } = render();
    await waitFor(() => expect(result.current.saved).toEqual(['old-script']));
  });

  it('makes a voice for a new text: speaks, then times, names it, and loads the voice', async () => {
    const { result } = render();
    act(() => result.current.setText(TEXT));
    expect(result.current.view.state).toBe('none');

    await act(() => result.current.makeVoice());

    expect(callsOf()).toEqual(['speak', 'transcribe']);
    expect(api.speakScript).toHaveBeenCalledWith({ name: 'alpha-beta-gamma-delta-epsilon-zeta', text: TEXT, voice: 'Sulafat', replaceRecording: false });
    expect(api.transcribeVoice).toHaveBeenCalledWith('alpha-beta-gamma-delta-epsilon-zeta');
    expect(result.current.name).toBe('alpha-beta-gamma-delta-epsilon-zeta');
    await waitFor(() => expect(result.current.view.state).toBe('ready'));
    expect(result.current.voice.origin).toEqual({ source: 'generated', voice: 'Sulafat' });
    expect(result.current.step).toBe('idle');
    expect(result.current.problem).toBeNull();
  });

  it('keeps the name when the text changes, and sends the chosen voice', async () => {
    const { result } = render();
    act(() => result.current.setText(TEXT));
    await act(() => result.current.makeVoice());
    const name = result.current.name;
    act(() => {
      result.current.setText(`${TEXT} Eta theta.`);
      result.current.setSpeaker('Charon');
    });
    await act(() => result.current.makeVoice());
    expect(result.current.name).toBe(name);
    expect(api.speakScript).toHaveBeenLastCalledWith({ name, text: `${TEXT} Eta theta.`, voice: 'Charon', replaceRecording: false });
  });

  describe('with an own recording', () => {
    beforeEach(() => {
      api.speakScript.mockResolvedValueOnce('own-recording');
    });

    it('sends nothing more when the author says No', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(false);
      const { result } = render();
      act(() => result.current.setText(TEXT));
      await act(() => result.current.makeVoice());
      expect(window.confirm).toHaveBeenCalledTimes(1);
      expect(api.speakScript).toHaveBeenCalledTimes(1);
      expect(api.transcribeVoice).not.toHaveBeenCalled();
      expect(result.current.problem).toBeNull();
      expect(result.current.step).toBe('idle');
    });

    it('still asks before the text is left after a No, because nothing was saved', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
      const { result } = render();
      act(() => result.current.setText(TEXT));
      await act(() => result.current.makeVoice());
      confirm.mockClear();
      await act(() => result.current.open('old-script'));
      expect(confirm).toHaveBeenCalledWith('Leave this text? It is saved when its voice is made.');
      expect(result.current.text).toBe(TEXT);
    });

    it('names the story in the question', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
      const { result } = render();
      act(() => result.current.useLines('uc-voice-001', ['One line.']));
      await act(() => result.current.makeVoice());
      expect(confirm).toHaveBeenCalledWith(
        'This story ("uc-voice-001") has your own recording. Replace it with a generated voice? The recording is then deleted and can\'t be restored.',
      );
    });

    it('sends the request again with replaceRecording when the author says Yes', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      const { result } = render();
      act(() => result.current.setText(TEXT));
      await act(() => result.current.makeVoice());
      expect(api.speakScript).toHaveBeenCalledTimes(2);
      expect(api.speakScript.mock.calls[0][0].replaceRecording).toBe(false);
      expect(api.speakScript.mock.calls[1][0].replaceRecording).toBe(true);
      expect(api.transcribeVoice).toHaveBeenCalledTimes(1);
    });
  });

  it('does not transcribe and keeps the old voice when the speech fails', async () => {
    disk.set('old-script', { generated: true, transcribed: true });
    api.speakScript.mockRejectedValue(new Error('Google rejected the key.'));
    api.fetchScript.mockResolvedValue(TEXT);
    const { result } = render();
    await act(() => result.current.open('old-script'));
    await waitFor(() => expect(result.current.view.state).toBe('ready'));
    act(() => result.current.setText(`${TEXT} Eta theta.`));
    await act(() => result.current.makeVoice());
    expect(api.transcribeVoice).not.toHaveBeenCalled();
    expect(result.current.problem).toBe('Google rejected the key.');
    expect(result.current.voice.hasSound).toBe(true);
    expect(result.current.voice.record).not.toBeNull();
    expect(result.current.step).toBe('idle');
  });

  it('keeps asking before a text is left whose voice was not made, and not once it was', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    api.speakScript.mockRejectedValueOnce(new Error('Failed to fetch'));
    const { result } = render();
    act(() => result.current.setText(TEXT));
    await act(() => result.current.makeVoice());
    await act(() => result.current.open(null));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(result.current.text).toBe(TEXT);

    await act(() => result.current.makeVoice());
    await act(() => result.current.open(null));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(result.current.text).toBe('');
  });

  it('lists the saved scripts again after a failed speech: its text was saved', async () => {
    api.speakScript.mockRejectedValue(new Error('Google rejected the key.'));
    const { result } = render();
    await waitFor(() => expect(result.current.saved).toEqual(['old-script']));
    act(() => result.current.setText(TEXT));
    const name = 'alpha-beta-gamma-delta-epsilon-zeta';
    api.fetchScriptNames.mockImplementation(async (kind = 'script') => (kind === 'narration' ? [name, 'old-script'] : []));
    await act(() => result.current.makeVoice());
    expect(result.current.saved).toEqual([name, 'old-script']);
    expect(result.current.problem).toBe('Google rejected the key.');
  });

  it.each(['script', 'narration'])('sends nothing when the names of the kind %s cannot be read', async (broken) => {
    const { result } = render();
    await waitFor(() => expect(result.current.saved).toEqual(['old-script']));
    api.fetchScriptNames.mockImplementation(async (kind = 'script') => {
      if (kind === broken) throw new Error('The names could not be read.');
      return [];
    });
    act(() => result.current.setText(TEXT));
    await act(() => result.current.makeVoice());
    expect(api.speakScript).not.toHaveBeenCalled();
    expect(result.current.problem).toBe('The names could not be read.');
    expect(result.current.name).toBeNull();
    expect(result.current.step).toBe('idle');
  });

  it('loads the voice again after a failed speech, as it may have been changed elsewhere', async () => {
    disk.set('old-script', { generated: true, transcribed: false });
    const { result } = render();
    await act(() => result.current.open('old-script'));
    await waitFor(() => expect(result.current.view.state).toBe('untimed'));
    api.speakScript.mockImplementation(async () => {
      disk.set('old-script', { generated: false, transcribed: true });
      throw new Error('The voice was changed meanwhile.');
    });
    await act(() => result.current.makeVoice());
    await waitFor(() => expect(result.current.voice.record).not.toBeNull());
    expect(result.current.voice.origin).toEqual({});
    expect(result.current.problem).toBe('The voice was changed meanwhile.');
    expect(api.transcribeVoice).not.toHaveBeenCalled();
  });

  it('is untimed when the transcription fails, and Find the times asks only for it', async () => {
    api.transcribeVoice.mockRejectedValueOnce(new Error('The transcription failed.'));
    const { result } = render();
    act(() => result.current.setText(TEXT));
    await act(() => result.current.makeVoice());
    await waitFor(() => expect(result.current.view.state).toBe('untimed'));
    expect(result.current.problem).toBe('The transcription failed.');

    api.speakScript.mockClear();
    await act(() => result.current.findTimes());
    expect(api.speakScript).not.toHaveBeenCalled();
    expect(api.transcribeVoice).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(result.current.view.state).toBe('ready'));
    expect(result.current.problem).toBeNull();
  });

  it('shares the voice of the story of the lab when the script has its name', async () => {
    const story = { name: 'uc-voice-001', voice: storyVoice() };
    const { result } = render(story);
    act(() => result.current.useLines('uc-voice-001', ['One line.', '', 'Two lines.']));
    expect(result.current.text).toBe('One line.\nTwo lines.');
    expect(result.current.name).toBe('uc-voice-001');
    expect(result.current.voice).toBe(story.voice);
    await act(() => result.current.makeVoice());
    expect(story.voice.reload).toHaveBeenCalled();
    expect(api.fetchVoice).not.toHaveBeenCalled();
  });

  it('loads the voice of its own script, not the one of the story that changed meanwhile', async () => {
    const first = { name: 'story-a', voice: storyVoice() };
    const later = { name: 'story-b', voice: storyVoice() };
    const { result, rerender } = render(first);
    act(() => result.current.useLines('story-a', ['Alpha beta gamma.', 'Delta epsilon zeta.']));
    expect(result.current.voice).toBe(first.voice);
    let answer: (value: string) => void = () => undefined;
    api.speakScript.mockImplementationOnce(() => new Promise<string>((resolve) => (answer = resolve)));
    let making: Promise<VoiceOutcome | void> = Promise.resolve();
    act(() => {
      making = result.current.makeVoice();
    });
    await waitFor(() => expect(api.speakScript).toHaveBeenCalled());
    rerender({ story: later });
    await waitFor(() => expect(result.current.voice.isLoading).toBe(false));
    api.fetchVoice.mockClear();
    disk.set('story-a', { generated: true, transcribed: false });
    await act(async () => {
      answer('made');
      await making;
    });
    expect(first.voice.reload).not.toHaveBeenCalled();
    expect(later.voice.reload).not.toHaveBeenCalled();
    expect(api.transcribeVoice).toHaveBeenCalledWith('story-a');
    expect(api.fetchVoice.mock.calls).toEqual([['story-a']]);
    await waitFor(() => expect(result.current.view.state).toBe('ready'));
  });

  describe('lines of a story whose name has a saved script', () => {
    const useOldName = () => {
      const { result } = render();
      act(() => result.current.useLines('old-script', ['Alpha beta gamma.', 'Delta epsilon zeta.']));
      return result;
    };

    it('asks before the saved script is replaced; No sends nothing and keeps the text', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
      const result = useOldName();
      await act(() => result.current.makeVoice());
      expect(confirm).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('"old-script"'));
      expect(api.speakScript).not.toHaveBeenCalled();
      expect(result.current).toMatchObject({ step: 'idle', problem: null, text: 'Alpha beta gamma.\nDelta epsilon zeta.' });
    });

    it('makes the voice after Yes, and does not ask again', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
      const result = useOldName();
      await act(() => result.current.makeVoice());
      await act(() => result.current.makeVoice());
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(api.speakScript).toHaveBeenCalledTimes(2);
    });

    it('does not ask when the saved script has the same text', async () => {
      const confirm = vi.spyOn(window, 'confirm');
      api.fetchScript.mockResolvedValue('Alpha beta gamma.\nDelta epsilon zeta.\n');
      const result = useOldName();
      await act(() => result.current.makeVoice());
      expect(confirm).not.toHaveBeenCalled();
      expect(api.speakScript).toHaveBeenCalledTimes(1);
    });

    it('sends nothing when the saved script cannot be read', async () => {
      api.fetchScript.mockRejectedValue(new Error('No connection.'));
      const result = useOldName();
      await act(() => result.current.makeVoice());
      expect(result.current.problem).toBe('No connection.');
      expect(api.speakScript).not.toHaveBeenCalled();
    });
  });

  describe('following the story that is opened', () => {
    it('takes over its script when the box is empty, or holds a saved text', async () => {
      const confirm = vi.spyOn(window, 'confirm');
      const { result } = render();
      act(() => result.current.follow('story-a', 'Words of A.\n'));
      expect(result.current).toMatchObject({ name: 'story-a', text: 'Words of A.\n', isFromStory: false });
      act(() => result.current.follow('story-b', 'Words of B.\n'));
      expect(result.current).toMatchObject({ name: 'story-b', text: 'Words of B.\n' });
      await act(() => result.current.open(null));
      expect(confirm).not.toHaveBeenCalled();
    });

    it('leaves a text that is not saved', () => {
      const confirm = vi.spyOn(window, 'confirm');
      const { result } = render();
      act(() => result.current.follow('story-a', 'Words of A.'));
      act(() => result.current.setText('Words of A, and more.'));
      act(() => result.current.follow('story-b', 'Words of B.'));
      expect(result.current).toMatchObject({ name: 'story-a', text: 'Words of A, and more.' });
      expect(confirm).not.toHaveBeenCalled();
    });

    it('takes the place of the lines of a story, which were not written here', () => {
      const { result } = render();
      act(() => result.current.useLines('story-a', ['One line.']));
      expect(result.current.isFromStory).toBe(true);
      act(() => result.current.follow('story-b', 'Words of B.'));
      expect(result.current).toMatchObject({ name: 'story-b', text: 'Words of B.', isFromStory: false });
    });

    it('drops a script that is still loading', async () => {
      let answer: (script: string) => void = () => undefined;
      api.fetchScript.mockImplementationOnce(() => new Promise<string>((resolve) => (answer = resolve)));
      const { result } = render();
      let opening: Promise<void> = Promise.resolve();
      act(() => {
        opening = result.current.open('old-script');
      });
      act(() => result.current.follow('story-a', 'Words of A.'));
      await act(async () => {
        answer('Saved text.');
        await opening;
      });
      expect(result.current).toMatchObject({ name: 'story-a', text: 'Words of A.' });
    });

    it('leaves the text whose voice is being made', async () => {
      let answer: (value: string) => void = () => undefined;
      api.speakScript.mockImplementationOnce(() => new Promise<string>((resolve) => (answer = resolve)));
      const { result } = render();
      act(() => result.current.follow('story-a', TEXT));
      let making: Promise<VoiceOutcome | void> = Promise.resolve();
      act(() => {
        making = result.current.makeVoice();
      });
      await waitFor(() => expect(api.speakScript).toHaveBeenCalled());
      act(() => result.current.follow('story-b', 'Words of B.'));
      await act(async () => {
        answer('made');
        await making;
      });
      expect(result.current).toMatchObject({ name: 'story-a', text: TEXT });
    });
  });

  it('holds a text that was saved elsewhere as a saved one, under its name', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    const { result } = render();
    await waitFor(() => expect(result.current.saved).toEqual(['old-script']));
    act(() => result.current.useLines('uc-voice-001', ['One line.']));
    act(() => result.current.setText(TEXT));
    act(() => result.current.keep('my-script', TEXT));
    expect(result.current).toMatchObject({ name: 'my-script', text: TEXT, isFromStory: false, saved: ['my-script', 'old-script'] });
    await act(() => result.current.open(null));
    expect(confirm).not.toHaveBeenCalled();
  });

  describe('what became of the voice', () => {
    const made = async (prepare: () => void = () => undefined, target?: string) => {
      prepare();
      const { result } = render();
      act(() => result.current.setText(TEXT));
      const outcome = await act(() => result.current.makeVoice(target));
      return { outcome, result };
    };

    it('is ready, and the lines of a story are a script from then on', async () => {
      expect((await made()).outcome).toEqual({ kind: 'ready' });
      const { result } = render();
      act(() => result.current.useLines('story-a', ['One line.']));
      expect(await act(() => result.current.makeVoice())).toEqual({ kind: 'ready' });
      expect(result.current.isFromStory).toBe(false);
    });

    it('is untimed with the reason, also from Find the times', async () => {
      const { outcome, result } = await made(() => void api.transcribeVoice.mockRejectedValue(new Error('The transcription failed.')));
      expect(outcome).toEqual({ kind: 'untimed', reason: 'The transcription failed.' });
      expect(await act(() => result.current.findTimes())).toEqual({ kind: 'untimed', reason: 'The transcription failed.' });
      api.transcribeVoice.mockResolvedValue(recordOf([]));
      expect(await act(() => result.current.findTimes())).toEqual({ kind: 'ready' });
    });

    it('is no voice with the reason when the speech fails', async () => {
      const { outcome } = await made(() => void api.speakScript.mockRejectedValue(new Error('Google rejected the key.')));
      expect(outcome).toEqual({ kind: 'no-voice', reason: 'Google rejected the key.' });
    });

    it('is stopped when the author keeps the recording, and when there is nothing to do', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(false);
      const { outcome } = await made(() => void api.speakScript.mockResolvedValue('own-recording'));
      expect(outcome).toEqual({ kind: 'stopped' });
      const { result } = render();
      expect(await act(() => result.current.makeVoice())).toEqual({ kind: 'stopped' });
      expect(await act(() => result.current.findTimes())).toEqual({ kind: 'stopped' });
    });

    it('is made under a given name, without a question about the name or the saved text', async () => {
      const confirm = vi.spyOn(window, 'confirm');
      const { result } = render();
      await waitFor(() => expect(result.current.saved).toEqual(['old-script']));
      act(() => result.current.useLines('uc-voice-001', ['Alpha beta gamma.', 'Delta epsilon zeta.']));
      api.fetchScriptNames.mockClear();
      expect(await act(() => result.current.makeVoice('old-script'))).toEqual({ kind: 'ready' });
      expect(api.speakScript).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: 'old-script', replaceRecording: false }));
      expect(api.fetchScript).not.toHaveBeenCalled();
      expect(api.fetchScriptNames.mock.calls).toEqual([['narration']]);
      expect(confirm).not.toHaveBeenCalled();
      expect(result.current).toMatchObject({ name: 'old-script', isFromStory: false });
    });

    it('still asks about an own recording under a given name', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
      const { outcome } = await made(() => void api.speakScript.mockResolvedValue('own-recording'), 'old-script');
      expect(outcome).toEqual({ kind: 'stopped' });
      expect(confirm).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('This story ("old-script") has your own recording.'));
    });
  });

  describe('opening a script', () => {
    it('opens a saved script, or an empty one', async () => {
      const { result } = render();
      await act(() => result.current.open('old-script'));
      expect(api.fetchScript).toHaveBeenCalledWith('old-script', 'narration');
      expect(result.current.text).toBe('Saved text.');
      expect(result.current.name).toBe('old-script');
      await act(() => result.current.open(null));
      expect(result.current.text).toBe('');
      expect(result.current.name).toBeNull();
    });

    it('drops a script that is still loading when Make voice is pressed', async () => {
      let answer: (script: string) => void = () => undefined;
      api.fetchScript.mockImplementationOnce(() => new Promise<string>((resolve) => (answer = resolve)));
      const { result } = render();
      let opening: Promise<void> = Promise.resolve();
      act(() => {
        opening = result.current.open('old-script');
      });
      act(() => result.current.setText(TEXT));
      await act(() => result.current.makeVoice());
      await act(async () => {
        answer('Saved text.');
        await opening;
      });
      expect(result.current.text).toBe(TEXT);
      expect(result.current.name).toBe('alpha-beta-gamma-delta-epsilon-zeta');
    });

    it('asks first when text would be lost, and stays when the author says No', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
      const { result } = render();
      act(() => result.current.setText('Something I wrote.'));
      await act(() => result.current.open('old-script'));
      expect(confirm).toHaveBeenCalledWith('Leave this text? It is saved when its voice is made.');
      expect(result.current.text).toBe('Something I wrote.');
      confirm.mockReturnValue(true);
      await act(() => result.current.open('old-script'));
      expect(result.current.text).toBe('Saved text.');
    });

    it('does not ask for a text that was opened or sent and not changed', async () => {
      const confirm = vi.spyOn(window, 'confirm');
      const { result } = render();
      await act(() => result.current.open('old-script'));
      await act(() => result.current.open(null));
      expect(confirm).not.toHaveBeenCalled();
    });
  });
});
