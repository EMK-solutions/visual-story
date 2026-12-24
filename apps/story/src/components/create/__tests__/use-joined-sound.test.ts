// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import type { JoinedVoice } from '@visual-flow/story-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useJoinedSound, type VoiceReads } from '../use-joined-sound';
import { BOTH_SCENES } from './sound-host';

const joinedOf = (recordingId: string): JoinedVoice => ({
  runs: [{ recordingId, fromSeconds: 0, toSeconds: 2, startSeconds: 0 }],
  transcript: { words: [], durationSeconds: 2 },
});
const [FIRST, SECOND] = [joinedOf('r1'), joinedOf('r2')];

interface Request {
  url: string;
  body: unknown;
  signal: AbortSignal;
  answer: (response: Response) => Promise<void>;
}
let requests: Request[];
const urls = { made: 0, released: [] as string[] };

beforeEach(() => {
  requests = [];
  Object.assign(urls, { made: 0, released: [] });
  // As in a browser: an aborted request fails.
  vi.stubGlobal('fetch', (url: string, init: RequestInit) =>
    new Promise<Response>((resolve, reject) => {
      const signal = init.signal as AbortSignal;
      signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      const answer = (response: Response) => act(async () => resolve(response));
      requests.push({ url, body: JSON.parse(String(init.body)), signal, answer });
    }));
  URL.createObjectURL = () => `blob:${(urls.made += 1)}`;
  URL.revokeObjectURL = (url) => void urls.released.push(url);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const setUp = (joined: JoinedVoice | null) => renderHook((props: { joined: JoinedVoice | null }) => useJoinedSound('sb-1', props.joined), { initialProps: { joined } });
const sound = () => new Response('wav', { headers: { 'content-type': 'audio/wav' } });
const refusal = () => new Response(JSON.stringify({ error: 'This recording is gone.' }), { status: 404, headers: { 'content-type': 'application/json' } });

describe('useJoinedSound', () => {
  it('asks for nothing without a voice', () => {
    expect(setUp(null).result.current).toEqual({ status: 'none' });
    expect(requests).toEqual([]);
  });

  it('loads the sound of the runs, once', async () => {
    const { result, rerender } = setUp(FIRST);
    expect(result.current).toEqual({ status: 'loading' });
    expect(requests).toMatchObject([{ url: '/api/storyboards/sb-1/voice/joined', body: { runs: FIRST.runs, durationSeconds: 2 } }]);
    await requests[0]?.answer(sound());
    await vi.waitFor(() => expect(result.current).toMatchObject({ status: 'ready', url: 'blob:1' }), { timeout: 5_000 });
    rerender({ joined: FIRST });
    expect(requests).toHaveLength(1);
  });

  it('says why it failed, and asks again on retry', async () => {
    const { result } = setUp(FIRST);
    await requests[0]?.answer(refusal());
    await vi.waitFor(() => expect(result.current).toMatchObject({ status: 'failed', message: 'This recording is gone.' }), { timeout: 5_000 });
    act(() => {
      if (result.current.status === 'failed') result.current.retry();
    });
    expect(result.current).toEqual({ status: 'loading' });
    await requests[1]?.answer(sound());
    await vi.waitFor(() => expect(result.current.status).toBe('ready'), { timeout: 5_000 });
  });

  it.each(['ready', 'failed'] as const)('reads the voice again before it asks again, and asks also when that read is %s', async (ending) => {
    const reload = vi.fn();
    const before: VoiceReads = { status: 'ready', view: BOTH_SCENES, reload };
    const { result, rerender } = renderHook((voice: VoiceReads) => useJoinedSound('sb-1', FIRST, voice), { initialProps: before });
    await requests[0]?.answer(refusal());
    await vi.waitFor(() => expect(result.current.status).toBe('failed'), { timeout: 5_000 });
    act(() => {
      if (result.current.status === 'failed') result.current.retry();
    });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual({ status: 'loading' });
    expect(requests).toHaveLength(1);
    rerender({ status: ending, view: ending === 'ready' ? { ...BOTH_SCENES } : null, reload });
    expect(requests).toHaveLength(2);
    await requests[1]?.answer(sound());
    await vi.waitFor(() => expect(result.current.status).toBe('ready'), { timeout: 5_000 });
  });

  it('counts a sound that cannot be played as failed, and gives another one on retry', async () => {
    const { result } = setUp(FIRST);
    await requests[0]?.answer(sound());
    await vi.waitFor(() => expect(result.current.status).toBe('ready'), { timeout: 5_000 });
    act(() => {
      if (result.current.status === 'ready') result.current.fail();
    });
    expect(result.current).toMatchObject({ status: 'failed', message: 'The sound of the voice could not be played.' });
    expect(urls.released).toEqual(['blob:1']);
    act(() => {
      if (result.current.status === 'failed') result.current.retry();
    });
    await requests[1]?.answer(sound());
    await vi.waitFor(() => expect(result.current).toMatchObject({ status: 'ready', url: 'blob:2' }), { timeout: 5_000 });
  });

  it('aborts the request when the voice is another one', async () => {
    const { result, rerender } = setUp(FIRST);
    rerender({ joined: SECOND });
    expect(requests.map(({ signal }) => signal.aborted)).toEqual([true, false]);
    // The failure of the aborted request is not shown.
    await act(async () => {});
    expect(result.current).toEqual({ status: 'loading' });
    await requests[1]?.answer(sound());
    await vi.waitFor(() => expect(result.current).toMatchObject({ status: 'ready', url: 'blob:1' }), { timeout: 5_000 });
    rerender({ joined: FIRST });
    expect(result.current).toEqual({ status: 'loading' });
    expect(urls.released).toEqual(['blob:1']);
  });

  it('releases the sound and aborts on the way out', async () => {
    const { result, unmount } = setUp(FIRST);
    await requests[0]?.answer(sound());
    await vi.waitFor(() => expect(result.current.status).toBe('ready'), { timeout: 5_000 });
    unmount();
    expect(urls.released).toEqual(['blob:1']);
    setUp(SECOND).unmount();
    expect(requests[1]?.signal.aborted).toBe(true);
  });
});
