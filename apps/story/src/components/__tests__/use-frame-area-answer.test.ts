// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useFrameAreaAnswer } from '../use-frame-area-answer';

interface Call {
  url: string;
  resolve(response: Response): void;
  reject(error: Error): void;
}

function fakeFetch() {
  const calls: Call[] = [];
  const fetch = vi.fn(
    (url: string) =>
      new Promise<Response>((resolve, reject) => {
        calls.push({ url, resolve, reject });
      }),
  );
  vi.stubGlobal('fetch', fetch);
  return { fetch, calls };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('useFrameAreaAnswer', () => {
  it.each([null, 'kl5-14-bullets-agenda'])('is none for %j and asks nothing', (id) => {
    const { fetch } = fakeFetch();
    const { result } = renderHook(() => useFrameAreaAnswer(id));
    expect(result.current).toEqual({ status: 'none' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('loads the answer of a Frame areas story', async () => {
    const { fetch, calls } = fakeFetch();
    const { result } = renderHook(() => useFrameAreaAnswer('fa-agenda'));
    expect(result.current).toEqual({ status: 'loading' });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(calls[0]?.url).toBe('/api/frame-areas?id=fa-agenda');
    await act(async () => calls[0]?.resolve(json({ answer: { title: 'Agenda' } })));
    await waitFor(() => expect(result.current).toEqual({ status: 'ready', answer: { title: 'Agenda' } }));
  });

  it('loads the answer of a story with a speaker', async () => {
    const { calls } = fakeFetch();
    const { result } = renderHook(() => useFrameAreaAnswer('speaker-split-corner'));
    expect(calls[0]?.url).toBe('/api/frame-areas?id=speaker-split-corner');
    await act(async () => calls[0]?.resolve(json({ answer: 'corner' })));
    await waitFor(() => expect(result.current).toEqual({ status: 'ready', answer: 'corner' }));
  });

  it.each([
    ['a 404', () => json({ error: 'No such frame-area story' }, 404)],
    ['a body without an answer', () => json({ project: {} })],
  ])('fails on %s', async (_name, response) => {
    const { calls } = fakeFetch();
    const { result } = renderHook(() => useFrameAreaAnswer('fa-agenda'));
    await act(async () => calls[0]?.resolve(response()));
    await waitFor(() => expect(result.current).toEqual({ status: 'failed' }));
  });

  it('fails when the request is rejected', async () => {
    const { calls } = fakeFetch();
    const { result } = renderHook(() => useFrameAreaAnswer('fa-agenda'));
    await act(async () => calls[0]?.reject(new Error('offline')));
    await waitFor(() => expect(result.current).toEqual({ status: 'failed' }));
  });

  it('never shows the previous story, and drops a late answer for it', async () => {
    const { calls } = fakeFetch();
    const seen: string[] = [];
    const { result, rerender } = renderHook((id: string) => {
      const answer = useFrameAreaAnswer(id);
      seen.push(`${id}:${answer.status}`);
      return answer;
    }, { initialProps: 'fa-agenda' });
    await act(async () => calls[0]?.resolve(json({ answer: 'agenda' })));
    await waitFor(() => expect(result.current).toEqual({ status: 'ready', answer: 'agenda' }));
    seen.length = 0;
    rerender('fa-org-chart');
    expect(seen[0]).toBe('fa-org-chart:loading');
    expect(calls).toHaveLength(2);
    await act(async () => calls[1]?.resolve(json({ answer: 'org' })));
    await waitFor(() => expect(result.current).toEqual({ status: 'ready', answer: 'org' }));
  });

  it('drops a response for an earlier id that arrives after the change', async () => {
    const { calls } = fakeFetch();
    const { result, rerender } = renderHook((id: string) => useFrameAreaAnswer(id), { initialProps: 'fa-agenda' });
    rerender('fa-org-chart');
    await act(async () => calls[1]?.resolve(json({ answer: 'org' })));
    await waitFor(() => expect(result.current).toEqual({ status: 'ready', answer: 'org' }));
    await act(async () => calls[0]?.resolve(json({ answer: 'agenda' })));
    expect(result.current).toEqual({ status: 'ready', answer: 'org' });
  });
});
