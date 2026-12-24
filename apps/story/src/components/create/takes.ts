import type { EndReason, RecordedSound } from '@/components/voice/recording';

/** A recording from the microphone that is not saved. `sceneIds`: what was to be read; null: the author spoke freely. */
export interface Take {
  sound: RecordedSound;
  sceneIds: readonly string[] | null;
}

/** The takes that wait for the author: the new one, and the one before it until one of them is used or thrown away. */
export interface Takes {
  /** Two at most, the earlier one first. */
  kept: readonly Take[];
  /** Which of them the page shows. */
  shown: number;
  /** Why the earlier one is shown and not the new one. */
  notice: string | null;
}

export type OtherTake = 'earlier' | 'new';

export const NO_TAKES: Takes = { kept: [], shown: 0, notice: null };

const SILENT_NOTICE = 'The new recording is almost silent, so the earlier one is shown first.';
const ENDED_NOTICES: Record<EndReason, string> = {
  disconnected: 'The microphone was disconnected, so the earlier recording is shown first.',
  failed: 'The new recording stopped by itself, so the earlier one is shown first.',
};

export const shownTake = ({ kept, shown }: Takes): Take | null => kept[shown] ?? null;

/** What the take is that waits behind the shown one; null: there is none. */
export function otherTake({ kept, shown }: Takes): OtherTake | null {
  if (kept.length < 2) return null;
  return shown === 0 ? 'new' : 'earlier';
}

/** The new take beside the one that waits: never called while two are kept, so none is dropped without a press. `endedBy`: it ended by itself. One that is probably worse does not hide a good one. */
export function withNewTake(takes: Takes, take: Take, endedBy: EndReason | null): Takes {
  const earlier = shownTake(takes);
  if (earlier === null) return { ...NO_TAKES, kept: [take] };
  const kept = [earlier, take];
  const notice = take.sound.isSilent ? SILENT_NOTICE : endedBy === null ? null : ENDED_NOTICES[endedBy];
  return notice === null || earlier.sound.isSilent ? { kept, shown: 1, notice: null } : { kept, shown: 0, notice };
}

export const withOtherShown = ({ kept, shown }: Takes): Takes => ({ kept, shown: kept.length < 2 ? shown : 1 - shown, notice: null });

/** The shown take is used. One of the same scenes was the other choice and goes; one of other scenes still waits. */
export function withoutUsed(takes: Takes): Takes {
  const used = shownTake(takes)?.sceneIds ?? null;
  const isSame = ({ sceneIds }: Take): boolean => JSON.stringify(sceneIds) === JSON.stringify(used);
  return { ...NO_TAKES, kept: takes.kept.filter((take) => !isSame(take)) };
}

export const withoutShown = ({ kept, shown }: Takes): Takes => ({ ...NO_TAKES, kept: kept.filter((_, index) => index !== shown) });
