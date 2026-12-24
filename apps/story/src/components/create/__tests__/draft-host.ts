import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { vi } from 'vitest';
import type { VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { DraftOverview } from '../DraftOverview';
import { useSceneDraft, type SceneDraftState } from '../use-scene-draft';
import type { VoicePlayer } from '../use-voice-player';
import { DOC_ID } from './fake-api';
import { recordingsStateOf } from './recordings-state';
import { saidView } from './spoken-scenes';
import { voiceStateOf } from './voice-state';

/** Two recordings of two sentences each: r1 at 0 and 2 s, r2 at 0 and 2.5 s. */
export const HEARD = ['Red apples grow here.', 'Yellow taxis wait outside.', 'Seven sailors crossed the ocean.', 'Purple mountains touch clouds.'];
export const TWO_RECORDINGS = saidView({ r1: `${HEARD[0]} ${HEARD[1]}`, r2: `${HEARD[2]} ${HEARD[3]}` });

/** What the last drawing had. */
export const draftNow: { state: SceneDraftState | null } = { state: null };

export interface DraftHostOptions {
  view?: VoiceView;
  scenes?: StoryboardScene[];
  player?: Partial<VoicePlayer>;
  over?: Partial<SceneDraftState>;
  isOutdated?: boolean;
}

/** The page *Scenes from recordings* with the real draft, and a player that only notes what it is asked for. */
export function showDraft(options: DraftHostOptions = {}) {
  const player: VoicePlayer = { target: null, isLoading: false, message: null, audio: { current: null }, toggle: vi.fn(), stop: vi.fn(), stopRecording: vi.fn(), ...options.player };
  const onMake = vi.fn();
  function Host({ view = TWO_RECORDINGS, scenes = [], player: play, over, isOutdated = false }: DraftHostOptions) {
    const voice = voiceStateOf(view, { isOutdated });
    const sceneDraft = { ...useSceneDraft({ storyboardId: DOC_ID, scenes, update: () => undefined, voice, whenSaved: () => undefined }), ...over };
    draftNow.state = sceneDraft;
    return createElement(DraftOverview, { scenes, voice, recordings: recordingsStateOf(), sceneDraft, player: { ...player, ...play }, onRecord: () => undefined, onMake, onClose: () => undefined });
  }
  const page = render(createElement(Host, options));
  return { ...page, player, onMake, user: userEvent.setup(), again: (next: DraftHostOptions) => page.rerender(createElement(Host, { ...options, ...next })) };
}

export const button = (name: string | RegExp) => screen.queryByRole<HTMLButtonElement>('button', { name });
export const draftScene = (n: number) => screen.getByRole('region', { name: `Scene ${n}` });
export const draftTitle = (n: number) => screen.getByRole<HTMLInputElement>('textbox', { name: `Title of scene ${n}` });
/** The sentences of each scene. */
export const draftSentences = (): string[][] =>
  screen.queryAllByRole('region', { name: /^Scene \d+$/ }).map((scene) =>
    within(scene).getAllByRole('listitem').map((item) => HEARD.filter((text) => item.textContent?.includes(text)).join()),
  );
