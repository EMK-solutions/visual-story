'use client';

import { isSameLook } from '@/lib/story-look';
import { THEME_CHOICE_MODEL, type StoryboardSettings } from '@/lib/storyboard-doc';
import { lookSharing, sharingWords } from './edition-words';
import { TEXT_BUTTON } from './option-card';
import type { WorkspaceEditions } from './use-workspace-editions';

export interface LookShareProps extends WorkspaceEditions {
  editionId: string;
  settings: StoryboardSettings;
  /** The variant has another kind of look now. */
  onSwitched: () => void;
}

const DROP_QUESTION = 'The own look of this variant will be dropped. Use the look the other variants share?';

/** Which variants have the look on the page, and the way to an own look and back. For a story with several variants. */
export function LookShare({ editions, editionId, actions, blocked, settings, onSwitched }: LookShareProps) {
  const sharing = lookSharing(editions, editionId);
  const { hasOwnLook, shared } = sharing;
  const isOff = blocked !== null || actions.isBusy;
  const switchTo = async (isOwn: boolean): Promise<void> => {
    if (!isOwn && shared !== null && !isSameLook(settings, shared) && !window.confirm(DROP_QUESTION)) return;
    if (await actions.setOwnLook(editionId, isOwn)) onSwitched();
  };
  const canSwitch = hasOwnLook ? shared !== null : sharing.sharing > 1;
  return (
    <>
      <span className="shrink-0 rounded border border-slate-300 bg-slate-50 px-1.5 py-px text-xs text-slate-700">{sharingWords(sharing)}</span>
      {canSwitch ? (
        <button type="button" disabled={isOff} onClick={() => void switchTo(!hasOwnLook)} className={`${TEXT_BUTTON} disabled:opacity-50`}>
          {hasOwnLook ? 'Use the shared look' : 'Use an own look'}
        </button>
      ) : null}
      {settings.themeId === THEME_CHOICE_MODEL && !hasOwnLook && sharing.sharing > 1 ? <p className="basis-full text-[13px] text-slate-600">The model picks the colours for each variant, so they can differ.</p> : null}
    </>
  );
}
