// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { Activity, createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_DRAFT, scriptSentences, type SceneDraft } from '@/lib/scene-draft';
import { fakeApi, jsonResponse, storedDoc } from './fake-api';
import { useSceneProposal, type SceneProposalState } from '../use-scene-proposal';

const SENTENCES = scriptSentences('Rain falls. Taxis wait.');
const ANSWER = { scenes: [{ title: 'Rain', first: 1 }, { title: 'Taxis', first: 2 }], answers: 1, provider: 'openai', model: 'm', costUsd: null, seconds: 2 };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useSceneProposal', () => {
  it('takes the answer after its effects ran again during the run, as in a Fast Refresh', async () => {
    let answer = (_response: Response): void => undefined;
    fakeApi({ 'POST /api/scene-proposal': () => new Promise<Response>((resolve) => (answer = resolve)) });
    const now: { proposal: SceneProposalState | null } = { proposal: null };
    const Host = () => {
      now.proposal = useSceneProposal(storedDoc({ scenes: [] }));
      return null;
    };
    // Hidden and shown again: the effects are cleaned up and run anew, the state stays.
    const at = (mode: 'visible' | 'hidden') => createElement(Activity, { mode, children: createElement(Host) });
    const page = render(at('visible'));
    let draft: SceneDraft = EMPTY_DRAFT;
    act(() => void now.proposal?.propose('script', SENTENCES, draft, (update) => (draft = update(draft))));
    expect(now.proposal?.run).not.toBeNull();
    page.rerender(at('hidden'));
    page.rerender(at('visible'));

    await act(async () => answer(jsonResponse(ANSWER)));

    expect(now.proposal?.run).toBeNull();
    expect(now.proposal?.outcome?.isFault).toBe(false);
    expect(draft.titles).toEqual({ s1: 'Rain', s2: 'Taxis' });
  });
});
