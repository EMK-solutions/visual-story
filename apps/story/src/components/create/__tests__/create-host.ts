import { KEY_FRAMES_FIXTURES, assembleKeyFrames } from '@visual-flow/story-core';
import { cleanup, configure, render, screen, waitFor } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { expect, vi } from 'vitest';
import type { StoryboardDoc, StoryboardMode } from '@/lib/storyboard-doc';
import type { EstimateAnswer, ModeEstimate, ScenesEstimate } from '@/lib/storyboard-estimate';
import { StoryboardStudio } from '../StoryboardStudio';
import { DOC_ID, jsonResponse, storedDoc, type FakeRoute, type fakeApi } from './fake-api';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_V1 } from './parcel-versions';

/** The *Create* step on a storyboard with two scenes and no version, and what its tests press. */

// The autosave waits 800 ms before it saves.
configure({ asyncUtilTimeout: 5_000 });

const { parcel } = KEY_FRAMES_FIXTURES;
export const SCENES = [
  { id: 'scene-1', title: 'In the warehouse', shows: 'Where an order starts.', speech: 'Every order starts in our warehouse. Within an hour, a parcel leaves the shelf.' },
  { id: 'scene-2', title: 'On the road', shows: 'The parcel travels.', speech: "It travels to the customer's door. Ninety-eight of a hundred arrive the next day." },
];
export const GET = `GET /api/storyboards/${DOC_ID}`;
export const PUT = `PUT /api/storyboards/${DOC_ID}`;
export const ESTIMATE = `GET /api/storyboards/${DOC_ID}/estimate`;
export const POST = 'POST /api/storyboard-agent';
export const VERSION = `${GET}/versions/v1`;

export const readyDoc = (): StoryboardDoc => storedDoc({ scenes: SCENES, versions: [], currentVersionId: null });
export const keptDoc = (): StoryboardDoc => storedDoc({ scenes: SCENES });
const estimate = (mode: StoryboardMode): ModeEstimate => ({
  mode,
  model: { provider: 'openai', id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
  basis: 'measured',
  costUsd: { one: 0.0414, most: 0.1369 },
  seconds: { one: 29, most: 86 },
  basisNote: `From measured runs of GPT-6.2 Sol, for 4 segments (${mode}).`,
});
export const answer = (over: Partial<EstimateAnswer> = {}): EstimateAnswer => ({
  problem: null,
  segments: 4,
  estimates: { 'key-frames': estimate('key-frames'), animated: estimate('animated') },
  ...over,
});
/** What the route says for the scenes asked for. */
export const scenesAnswer = (over: Partial<ScenesEstimate> = {}): ScenesEstimate => ({ problem: null, segments: 4, estimate: estimate('key-frames'), ...over });
/** The estimate route: `?scenes=` is about those scenes, without it about the whole story. */
export const estimateRoute =
  (whole: () => EstimateAnswer = answer, scenes: (url: string) => ScenesEstimate = () => scenesAnswer()): FakeRoute =>
  (_init, url) =>
    jsonResponse(url.includes('?scenes=') ? scenes(url) : whole());
const project = (): unknown => JSON.parse(JSON.stringify(assembleKeyFrames(parcel.answer, parcel.segments, 'parcel').project));
const attempt = (faults: string[], seconds = 12) => ({ seconds, answerChars: 500, faults });
export const savedResponse = (mode: StoryboardMode = 'key-frames') => ({
  ok: true,
  done: true,
  mode,
  attempts: [attempt(['a', 'b']), attempt([], 10)],
  project: project(),
  projectAttempt: 2,
  model: 'gpt-6.2-sol',
  costUsd: 0.04,
  seconds: 22,
  saved: { doc: keptDoc(), version: (keptDoc().versions[0] as NonNullable<StoryboardDoc['versions'][0]>) },
});
export const failedResponse = () => ({ ...savedResponse(), ok: false, done: false, attempts: [attempt(['f1']), attempt(['f2']), attempt(['f3', 'f4', 'f5', 'f6'])], project: null, projectAttempt: null, saved: null });

export const show = () => render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 3 }));
export const CREATE = 'Create key frames for 2 scenes';
export const ANIMATED = 'Create animated draft';
export const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
export const waitForCreate = async () => {
  const main = await screen.findByRole<HTMLButtonElement>('button', { name: CREATE });
  await waitFor(() => expect(main.disabled).toBe(false));
};
export const create = async (user: ReturnType<typeof userEvent.setup>, name: typeof CREATE | typeof ANIMATED = CREATE) => {
  await waitForCreate();
  if (name === ANIMATED) await user.click(button('Other options'));
  await user.click(button(name));
};
export const stepButtons = () => Array.from(screen.getByRole('navigation', { name: 'Steps' }).querySelectorAll('button'));
export const current = () => stepButtons().findIndex((button) => button.getAttribute('aria-current') === 'step') + 1;
export const defer = () => {
  let resolve: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((done) => (resolve = done));
  return { promise, resolve };
};
export const baseRoutes = (over: Record<string, FakeRoute> = {}) => ({
  [GET]: () => jsonResponse({ doc: readyDoc() }),
  [ESTIMATE]: estimateRoute(),
  [VERSION]: () => jsonResponse({ version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }),
  ...over,
});
export const posts = (api: ReturnType<typeof fakeApi>) => api.calls.filter((call) => call.method === 'POST');

/** For `beforeEach` and `afterEach`. */
export const stubPage = () => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
export function clearPage(): void {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
}
