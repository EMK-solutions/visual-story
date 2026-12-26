import { isSpeakerOnly } from '../staging/types';
import type { Snapshot } from '../types';
import { SEEN_OPACITY } from './types';

/** Whether a key frame shows an element, by its own state there. One that the speaker fills shows nothing. */
export function isSeenIn(snapshot: Snapshot | undefined, id: string): boolean {
  const state = snapshot?.states[id];
  return snapshot !== undefined && state !== undefined && !isSpeakerOnly(snapshot) && state.opacity > SEEN_OPACITY;
}
