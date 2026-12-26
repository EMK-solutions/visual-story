// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useVoiceView } from '../use-voice-view';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';
import { voiceViewOf } from './voice-state';

const VIEW = voiceViewOf({ 'scene-1': { text: 'Hello.' } });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useVoiceView', () => {
  it('keeps the voice that is there while it is read again', async () => {
    const answers: ((response: Response) => void)[] = [];
    fakeApi({ [`GET /api/storyboards/${DOC_ID}/voice`]: () => new Promise<Response>((resolve) => answers.push(resolve)) });
    const isUnderWay = { current: false };
    const { result } = renderHook(() => useVoiceView(DOC_ID, isUnderWay));
    const now = () => result.current;
    expect(now().loaded).toMatchObject({ status: 'loading', view: null });
    await act(async () => answers[0]?.(jsonResponse(VIEW)));
    await vi.waitFor(() => expect(now().loaded.status).toBe('ready'), { timeout: 5_000 });
    const { view } = now().loaded;
    act(() => void now().readAnew());
    expect(now().loaded).toMatchObject({ status: 'ready', view });
    await act(async () => answers[1]?.(jsonResponse(VIEW)));
    // A new object says that the read has ended; for Review nothing is new.
    await vi.waitFor(() => expect(now().loaded.view).not.toBe(view), { timeout: 5_000 });
    expect(now().settled).toEqual({ view, revision: 0 });
    expect(now().settled.view).toBe(view);
  });
});
