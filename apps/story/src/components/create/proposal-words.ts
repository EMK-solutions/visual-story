import type { ProposalAnswer, ProposalEstimate } from '@/lib/scene-proposal';
import { CENT, dollars } from '@/lib/storyboard-estimate';
import { plural } from './scene-list';

/** What *Propose scenes* says. Pure. */

/** The page that asks: *Scenes from recordings*, or *Scenes from your script*. */
export type ProposalSource = 'recordings' | 'script';

export const PROPOSE = 'Propose scenes';
export const FINDING = 'Finding the scenes…';
export const ESTIMATING = 'Estimating…';
export const COST_NOT_ESTIMATED = 'The cost could not be estimated.';
export const NOT_PROPOSED = 'The scenes could not be proposed.';
/** Before scenes and titles that the author made go away. */
export const REPLACE_QUESTION = 'Replace the scenes and titles on this page? Your corrected words stay.';
export const WHAT_COMES = 'It gives titles and starts of scenes; your words stay as they are.';

/** On the page that did not ask, while the other one waits for its scenes. */
export const otherRunWords = (asked: ProposalSource): string => `Scenes are being proposed for your ${asked} now. Wait until they are there.`;

/** What it costs, or that it costs nothing. */
export function proposalCostWords({ model, isLocal, usd }: ProposalEstimate): string {
  if (isLocal) return `Runs on this computer with ${model}. No cost.`;
  if (usd === null) return 'The cost is not known.';
  const [from, to] = [dollars(usd.from), dollars(usd.to)];
  if (usd.to < CENT) return 'Under $0.01, not measured yet.';
  if (usd.from < CENT) return `Up to ${to}, not measured yet.`;
  return `About ${from === to ? to : `${from} to ${to}`}, not measured yet.`;
}

/** Where the words go; '' when they stay on this computer. */
export function whereWords({ model, isLocal }: ProposalEstimate, source: ProposalSource): string {
  return isLocal ? '' : `The words go to ${model}${source === 'recordings' ? ', no sound' : ''}.`;
}

/** The same when the estimate failed, so the model is not known by name. */
export const unnamedWhereWords = (source: ProposalSource): string =>
  `The words go to the model chosen in Brief, under Advanced.${source === 'recordings' ? ' No sound is sent.' : ''}`;

const paidWords = (costUsd: number | null): string[] => (costUsd === null || costUsd === 0 ? [] : [dollars(costUsd)]);

export const proposedWords = (scenes: number, { costUsd, seconds }: Pick<ProposalAnswer, 'costUsd' | 'seconds'>): string =>
  `${plural(scenes, 'scene')} proposed (${[...paidWords(costUsd), `${Math.round(seconds)} s`].join(', ')}). Change what does not fit.`;

export function unusableWords(costUsd: number | null): string {
  const [paid] = paidWords(costUsd);
  return `The answer could not be used, so nothing has changed${paid === undefined ? '' : ` (${paid})`}. Try again.`;
}
