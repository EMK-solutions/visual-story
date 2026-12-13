import type { VoiceNoticeText } from './voice-notice-text';

interface VoiceNoticeProps {
  notice: VoiceNoticeText;
  onOpenVoice: () => void;
  onMatchAgain: () => void;
  /** Something is being done with the recording, so it cannot be matched now. */
  isBusy: boolean;
  /** Why the last try did not work. */
  problem: string | null;
}

const LOOK: Record<VoiceNoticeText['kind'], string> = {
  'no-voice': 'border-amber-300 bg-amber-50 text-amber-950',
  info: 'border-slate-300 bg-white text-slate-700',
};

/** A line above the stage that says why there is no voice, or which lines it did not hear. */
export function VoiceNotice({ notice, onOpenVoice, onMatchAgain, isBusy, problem }: VoiceNoticeProps) {
  const { kind, text, button, canMatchAgain = false } = notice;
  return (
    <div role="status" data-kind={kind} className={`flex flex-wrap items-center gap-3 rounded-md border px-3 py-2 text-sm ${LOOK[kind]}`}>
      <span className="whitespace-pre-line">{text}</span>
      {canMatchAgain ? (
        <button type="button" disabled={isBusy} onClick={onMatchAgain} className="rounded-md bg-slate-900 px-3 py-1 text-sm text-white disabled:opacity-40">
          Match again
        </button>
      ) : null}
      {button ? (
        <button type="button" onClick={onOpenVoice} className={`rounded-md px-3 py-1 text-sm ${canMatchAgain ? 'bg-white text-slate-900' : 'bg-slate-900 text-white'}`}>
          {button}
        </button>
      ) : null}
      {canMatchAgain && problem ? (
        <span role="alert" className="w-full text-red-700">
          {problem}
        </span>
      ) : null}
    </div>
  );
}
