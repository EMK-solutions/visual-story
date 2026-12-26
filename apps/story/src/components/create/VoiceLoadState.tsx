import { PAGE_BUTTON } from './page-field';
import type { StoryVoiceState } from './use-story-voice';

/** While the voice is read, or why it could not be; nothing once it is there. */
export function VoiceLoadState({ voice }: { voice: Pick<StoryVoiceState, 'status' | 'loadMessage' | 'reload'> }) {
  if (voice.status === 'loading') return <p className="text-sm text-slate-600">Loading the voice…</p>;
  if (voice.status !== 'failed') return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p role="alert" className="text-sm text-amber-800">
        {voice.loadMessage}
      </p>
      <button type="button" onClick={voice.reload} className={PAGE_BUTTON}>
        Try again
      </button>
    </div>
  );
}
