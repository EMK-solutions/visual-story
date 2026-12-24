// @vitest-environment jsdom
import { act, cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SceneVoiceChanges, VoiceView } from '@/lib/story-voice';
import * as proposals from '@/lib/voice-proposal';
import { PlaceProposal } from '../PlaceProposal';
import type { VoicePlayer } from '../use-voice-player';
import { partOf, saidView, SPEECHES, SPOKEN_SCENES } from './spoken-scenes';

// The default of one second is too short when all test files run at once.
configure({ asyncUtilTimeout: 5_000 });
vi.setConfig({ testTimeout: 30_000 });

const STRAY = 'Hello everybody can you hear me';
const BOTH = `${SPEECHES[0]} ${SPEECHES[1]}`;
const madePart = [partOf('r9', 0, 5)];

const button = (name: string) => screen.queryByRole<HTMLButtonElement>('button', { name });
const tick = (n: number) => screen.getByRole<HTMLInputElement>('checkbox', { name: `Use for scene ${n}` });
const rows = () => within(screen.getByRole('list', { name: 'Scenes this voices' })).getAllByRole('listitem').map((item) => item.textContent);
const chooser = () => screen.queryByRole<HTMLSelectElement>('combobox', { name: 'Use the whole recording for' });

async function show(view: VoiceView, { recordingIds = Object.keys(view.transcripts), sceneIds = null as string[] | null, onUse = vi.fn(async (_changes: SceneVoiceChanges): Promise<void> => undefined) } = {}) {
  const player: VoicePlayer = { target: null, isLoading: false, message: null, audio: { current: null }, toggle: vi.fn(), stop: vi.fn(), stopRecording: vi.fn() };
  const onClose = vi.fn();
  const compared = vi.spyOn(proposals, 'proposalSteps');
  const part = (now: VoiceView) => createElement(PlaceProposal, { scenes: SPOKEN_SCENES, view: now, batch: { recordingIds, sceneIds }, player, onUse, onClose });
  const page = render(part(view));
  expect(screen.getByRole('status').textContent).toBe('Comparing with the script…');
  // Each recording takes a turn of its own.
  await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  return { user: userEvent.setup(), player, onUse, onClose, compared, page, again: (next: VoiceView) => page.rerender(part(next)) };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('which scenes this voices', () => {
  it('lists the scenes with their part, how it fits and what it replaces', async () => {
    const said = `${BOTH.replace('wait', 'stand')} ${SPEECHES[2]}`;
    await show(saidView({ r1: said, r2: SPEECHES[3] }, { 'scene-1': { generated: madePart, use: 'generated' }, 'scene-3': { own: [partOf('r2', 0, 1)], use: 'own' } }), { recordingIds: ['r1'] });
    expect(rows()).toEqual(['▶Scene 1r1.mp4, 0:00 to 0:02FitsThe generated voice is kept', '▶Scene 2r1.mp4, 0:02 to 0:041 word differs', '▶Scene 3r1.mp4, 0:04 to 0:06FitsReplaces my voice']);
    expect([1, 2, 3].map((n) => tick(n).checked)).toEqual([true, true, false]);
    expect(chooser()).toBeNull();
  });

  it('gives the ticked scenes their parts in one change, then closes', async () => {
    const { user, onUse, onClose } = await show(saidView({ r1: BOTH }));
    await user.click(tick(1));
    expect(button('Use for 1 scene')).not.toBeNull();
    await user.click(tick(2));
    expect(button('Use for 0 scenes')?.disabled).toBe(true);
    await user.click(tick(1));
    await user.click(tick(2));
    await user.click(button('Use for 2 scenes')!);
    expect(onUse).toHaveBeenCalledExactlyOnceWith({ 'scene-1': { own: [partOf('r1', 0, 2)], use: 'own' }, 'scene-2': { own: [partOf('r1', 2, 4)], use: 'own' } });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('changes nothing with Not now', async () => {
    const { user, onUse, onClose } = await show(saidView({ r1: BOTH }));
    await user.click(button('Not now')!);
    expect(onUse).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('shows the words that fit no scene', async () => {
    const { user } = await show(saidView({ r1: `${SPEECHES[0]} ${STRAY} ${SPEECHES[2]}` }));
    const words = screen.getByText('6 words fit no scene');
    expect(words.closest('details')?.open).toBe(false);
    await user.click(words);
    expect(words.closest('details')?.open).toBe(true);
    expect(screen.getByText(`r1.mp4, 0:02 to 0:05: "${STRAY}"`)).toBeTruthy();
  });

  it('names a chosen scene that was not heard, and ticks an own voice that is recorded again', async () => {
    const own = { own: [partOf('r2', 0, 1)], use: 'own' as const };
    await show(saidView({ r1: BOTH, r2: SPEECHES[3] }, { 'scene-1': own }), { recordingIds: ['r1'], sceneIds: ['scene-1', 'scene-2', 'scene-4'] });
    expect(screen.getByText('Scene 4 was not heard.')).toBeTruthy();
    expect([tick(1).checked, tick(2).checked]).toEqual([true, true]);
  });

  it('plays the part of a row only, and is silent when it closes', async () => {
    const { user, player, page } = await show(saidView({ r1: BOTH }));
    await user.click(button('Play the part for scene 2')!);
    expect(player.toggle).toHaveBeenCalledExactlyOnceWith('proposed scene-2', [[partOf('r1', 2, 4)]]);
    expect(player.stop).not.toHaveBeenCalled();
    page.unmount();
    expect(vi.mocked(player.stop).mock.calls).toEqual([['proposed scene-1'], ['proposed scene-2']]);
  });
});

describe('words that fit nothing', () => {
  it('can still be given to a scene as a whole', async () => {
    const { user, onUse } = await show(saidView({ r1: STRAY }));
    expect(screen.getByText('These words fit no scene of the script.')).toBeTruthy();
    expect([button('Use for 0 scenes'), button('Not now') !== null]).toEqual([null, true]);
    expect([...chooser()!.options].map(({ text }) => text)).toEqual(['Choose a scene', 'Scene 1', 'Scene 2', 'Scene 3', 'Scene 4', 'Scene 5']);
    await user.selectOptions(chooser()!, 'Scene 2');
    expect(rows()).toEqual([expect.stringMatching(/^▶Scene 2r1\.mp4, 0:00 to 0:03\d+ words differ$/)]);
    await user.selectOptions(chooser()!, 'Scene 3');
    expect(rows()).toHaveLength(1);
    await user.click(button('Use for 1 scene')!);
    expect(onUse).toHaveBeenCalledExactlyOnceWith({ 'scene-3': { own: [partOf('r1', 0, 3)], use: 'own' } });
  });

  it('of two recordings cannot', async () => {
    await show(saidView({ r1: STRAY, r2: 'Nothing of this belongs anywhere' }));
    expect(screen.getByText('These words fit no scene of the script.')).toBeTruthy();
    expect(chooser()).toBeNull();
  });
});

describe('while the question is open', () => {
  it('says why it could not be used and keeps the ticks', async () => {
    const onUse = vi.fn<(changes: SceneVoiceChanges) => Promise<void>>().mockRejectedValueOnce(new Error('A recording is gone.')).mockResolvedValueOnce(undefined);
    const { user, onClose } = await show(saidView({ r1: BOTH }), { onUse });
    await user.click(tick(1));
    await user.click(button('Use for 1 scene')!);
    expect(screen.getByRole('alert').textContent).toBe('A recording is gone.');
    expect([tick(1).checked, tick(2).checked, onClose.mock.calls.length]).toEqual([false, true, 0]);
    expect(document.activeElement).toBe(button('Use for 1 scene'));
    await user.click(button('Use for 1 scene')!);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('waits for its turn between two recordings, and drops the rest when it is closed', async () => {
    vi.useFakeTimers();
    const steps = vi.spyOn(proposals, 'proposalSteps');
    const player: VoicePlayer = { target: null, isLoading: false, message: null, audio: { current: null }, toggle: vi.fn(), stop: vi.fn(), stopRecording: vi.fn() };
    const options = { scenes: SPOKEN_SCENES, view: saidView({ r1: SPEECHES[0], r2: SPEECHES[1], r3: SPEECHES[2] }), batch: { recordingIds: ['r1', 'r2', 'r3'], sceneIds: null }, player, onUse: async () => undefined, onClose: () => undefined };
    const first = render(createElement(PlaceProposal, options));
    const next = vi.spyOn(steps.mock.results[0].value as ReturnType<typeof proposals.proposalSteps>, 'next');
    await act(async () => void vi.advanceTimersByTime(30));
    expect([next.mock.calls.length, screen.queryByRole('status') !== null]).toEqual([1, true]);
    first.unmount();
    await act(async () => void vi.runAllTimers());
    expect(next).toHaveBeenCalledOnce();
    render(createElement(PlaceProposal, options));
    await act(async () => void vi.runAllTimers());
    expect(rows()).toHaveLength(3);
  });

  it('sends one change however often the button is pressed', async () => {
    let end: () => void = () => undefined;
    const onUse = vi.fn(() => new Promise<void>((resolve) => (end = resolve)));
    const { user, onClose } = await show(saidView({ r1: BOTH }), { onUse });
    await user.click(button('Use for 2 scenes')!);
    await user.click(button('Saving…')!);
    await user.click(button('Not now')!);
    expect([onUse.mock.calls.length, onClose.mock.calls.length]).toEqual([1, 0]);
    await act(async () => end());
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('keeps the ticks and does not compare again when the voice is read again', async () => {
    const view = saidView({ r1: BOTH });
    const { user, compared, again } = await show(view);
    await user.click(tick(2));
    again({ ...view, voice: { ...view.voice, scenes: { 'scene-5': { generated: madePart, use: 'generated' } } } });
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 40))));
    expect([tick(1).checked, tick(2).checked]).toEqual([true, false]);
    expect(compared).toHaveBeenCalledOnce();
  });
});
