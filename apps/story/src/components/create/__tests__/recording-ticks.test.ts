// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import * as core from '@visual-flow/story-core';
import { DEFAULT_STORY_FORMAT } from '@/lib/story-format';
import { ScenesStep } from '../ScenesStep';
import type { RecordingsState } from '../use-recordings';
import type { ScriptPlace } from '../use-script-place';
import { recordingsStateOf } from './recordings-state';
import { partOf, saidView, SPEECHES, SPOKEN_SCENES } from './spoken-scenes';
import { voiceStateOf } from './voice-state';

vi.mock('@visual-flow/story-core', async (original) => {
  const real = await original<typeof import('@visual-flow/story-core')>();
  return { ...real, wordDifferences: vi.fn(real.wordDifferences), splitSegments: vi.fn(real.splitSegments) };
});

const VOICE = voiceStateOf(saidView({ r1: `${SPEECHES[0]} Indeed.` }, { 'scene-1': { own: [partOf('r1', 0, 2.5)], use: 'own' } }));
const PLACE: ScriptPlace = { sceneId: null, select: () => undefined, isListOpen: true, setListOpen: () => undefined, notices: [], setNotices: () => undefined, importText: '', setImportText: () => undefined };

function step(seconds: number) {
  const recorder: RecordingsState['recorder'] = { ...recordingsStateOf().recorder, state: { kind: 'recording', seconds, level: 0.5 } };
  return createElement(ScenesStep, { scenes: SPOKEN_SCENES, update: () => undefined, format: DEFAULT_STORY_FORMAT, name: 'Q3', rename: () => undefined, place: PLACE, storyboardId: 'q3', voice: VOICE, recordings: recordingsStateOf({ recorder, recordedScenes: RECORDED }) });
}
const RECORDED = SPOKEN_SCENES.map(({ id }) => id);

afterEach(cleanup);

it('compares and cuts no script again while only the time of the recording changes', () => {
  const page = render(step(0));
  page.getByRole('button', { name: /^Voice/ }).click();
  page.rerender(step(0.1));
  expect(page.getByRole('heading', { name: 'Record' })).toBeTruthy();
  expect(core.wordDifferences).toHaveBeenCalled();
  vi.mocked(core.wordDifferences).mockClear();
  vi.mocked(core.splitSegments).mockClear();
  page.rerender(step(65));
  expect(page.getByRole('timer').textContent).toBe('1:05 / 15:00');
  expect(core.wordDifferences).not.toHaveBeenCalled();
  expect(core.splitSegments).not.toHaveBeenCalled();
});
