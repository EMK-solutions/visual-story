import type { ElementState, SlotContent } from '../types';

export const CARD_IDS = ['card-1', 'card-2', 'card-3', 'card-4'] as const;

export const HIDDEN_HOLD_SECONDS = 0.5;
export const SPEECH_HOLD_SECONDS = 2;
export const TRANSITION_SECONDS = 1;

export const OVERVIEW_SNAPSHOT_ID = 'snap-overview';
export const HIDDEN_SNAPSHOT_ID = 'snap-hidden';

const CARD_WIDTH = 360;
const CARD_HEIGHT = 460;
const GAP = 48;
const ROW_WIDTH = CARD_IDS.length * CARD_WIDTH + (CARD_IDS.length - 1) * GAP;
const ROW_X = (1920 - ROW_WIDTH) / 2;
const ROW_Y = (1080 - CARD_HEIGHT) / 2;

const LARGE_WIDTH = 720;
const LARGE_HEIGHT = 820;
const LARGE_X = (1920 - LARGE_WIDTH) / 2;
const LARGE_Y = (1080 - LARGE_HEIGHT) / 2;

const SMALL_WIDTH = 200;
const SMALL_HEIGHT = 256;
const SMALL_OPACITY = 0.35;

/** Default faces for the four-card slots. Callers can replace any of them. */
export const FOUR_CARD_CONTENT: Record<(typeof CARD_IDS)[number], SlotContent> = {
  'card-1': { kind: 'icon-label', icon: 'sun', label: 'Light' },
  'card-2': { kind: 'icon-label', icon: 'leaf', label: 'Growth' },
  'card-3': { kind: 'icon-label', icon: 'bolt', label: 'Energy' },
  'card-4': { kind: 'icon-label', icon: 'home', label: 'Home' },
};

export function overviewState(index: number): ElementState {
  return {
    x: ROW_X + index * (CARD_WIDTH + GAP),
    y: ROW_Y,
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    opacity: 1,
  };
}

export function hiddenState(index: number): ElementState {
  return { ...overviewState(index), opacity: 0 };
}

export function statesFor(stateAtIndex: (index: number) => ElementState): Record<string, ElementState> {
  const states: Record<string, ElementState> = {};
  CARD_IDS.forEach((id, index) => {
    states[id] = stateAtIndex(index);
  });
  return states;
}

/** One card large and bright. The other three stay on their centers, smaller and dim. */
export function focusStates(focusIndex: number): Record<string, ElementState> {
  const states: Record<string, ElementState> = {};
  CARD_IDS.forEach((id, index) => {
    if (index === focusIndex) {
      states[id] = {
        x: LARGE_X,
        y: LARGE_Y,
        width: LARGE_WIDTH,
        height: LARGE_HEIGHT,
        opacity: 1,
      };
      return;
    }
    const overview = overviewState(index);
    const centerX = overview.x + overview.width / 2;
    const centerY = overview.y + overview.height / 2;
    states[id] = {
      x: centerX - SMALL_WIDTH / 2,
      y: centerY - SMALL_HEIGHT / 2,
      width: SMALL_WIDTH,
      height: SMALL_HEIGHT,
      opacity: SMALL_OPACITY,
    };
  });
  return states;
}
