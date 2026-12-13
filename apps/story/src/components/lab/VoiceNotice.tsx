import type { VoiceNoticeText } from './voice-notice-text';

/** A line above the stage that says why there is no voice. */
export function VoiceNotice({ notice, onOpenVoice }: { notice: VoiceNoticeText; onOpenVoice: () => void }) {
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
      <span>{notice.text}</span>
      {notice.button ? (
        <button type="button" onClick={onOpenVoice} className="rounded-md bg-slate-900 px-3 py-1 text-sm text-white">
          {notice.button}
        </button>
      ) : null}
    </div>
  );
}
