import { json } from '@/components/lab/lab-api';
import { proposalAnswerSchema, proposalEstimateSchema, type ProposalAnswer, type ProposalEstimate, type ProposalRequest } from '@/lib/scene-proposal';
import { getOrThrow, NO_CONNECTION_READ } from './studio-api';

/** Browser calls to `/api/scene-proposal`. Every answer is checked; every failure is an `Error` with a sentence to show. */

const PATH = '/api/scene-proposal';

/** What an estimate is asked for: numbers only, so no text of the author stands in an address. */
export interface ProposalAsk {
  chars: number;
  sentences: number;
  /** Left out: the default of the app. */
  model?: ProposalRequest['model'];
}

export async function fetchProposalEstimate({ chars, sentences, model }: ProposalAsk): Promise<ProposalEstimate> {
  const query = new URLSearchParams({ chars: String(chars), sentences: String(sentences), ...model });
  const answer = proposalEstimateSchema.safeParse(await json<unknown>(await getOrThrow(`${PATH}?${query}`)));
  if (!answer.success) throw new Error('The estimate could not be read.');
  return answer.data;
}

/** Asks the model for scenes. This is a paid call, unless the model runs on this computer. */
export async function askProposal(request: ProposalRequest): Promise<ProposalAnswer> {
  let response: Response;
  try {
    response = await fetch(PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request), cache: 'no-store' });
  } catch {
    throw new Error(NO_CONNECTION_READ);
  }
  const answer = proposalAnswerSchema.safeParse(await json<unknown>(response));
  if (!answer.success) throw new Error('The answer could not be read. Try again.');
  return answer.data;
}
