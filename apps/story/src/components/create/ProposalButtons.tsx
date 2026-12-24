import { PAGE_BUTTON } from './page-field';
import { proposalButtonWords } from './recording-words';
import type { ProposalState } from './use-proposal';

export interface ProposalButtonsProps {
  state: ProposalState;
  onClose: () => void;
}

const PRIMARY = 'min-h-9 w-fit rounded-md border border-slate-900 bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40';

/** Uses the ticked scenes, or leaves everything as it is. Both buttons stay on while the change is sent, so the focus stays where it is. */
export function ProposalButtons({ state, onClose }: ProposalButtonsProps) {
  const { proposal, ticked, isSending } = state;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {proposal === null || proposal.rows.length === 0 ? null : (
        <button type="button" disabled={ticked.size === 0} onClick={() => void state.send()} className={PRIMARY}>
          {isSending ? 'Saving…' : proposalButtonWords(ticked.size)}
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          if (!isSending) onClose();
        }}
        className={PAGE_BUTTON}
      >
        Not now
      </button>
      <span className="text-[13px] text-slate-600">The recordings stay in the list either way.</span>
    </div>
  );
}
