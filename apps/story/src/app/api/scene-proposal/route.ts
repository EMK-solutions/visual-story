import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { PROPOSAL_LIMITS, proposalProblem, proposalRequestSchema, type ProposalAnswer } from '@/lib/scene-proposal';
import { chooseModel, modelErrorResponse, modelField, modelReport, storedModel } from '@/lib/server/agent-model';
import { refusedStudio } from '@/lib/server/story-store';
import { createChat, type ModelUsage } from '@/lib/server/models';
import { usageMeter } from '@/lib/server/usage/request-meter';
import { estimateProposal, proposalJsonSchema, proposeScenes } from '@/lib/server/scene-proposal';
import { failedRunWords } from '@/lib/storyboard-estimate';

/** Seconds. The most the free plan of the hosting service gives; a plan that is paid allows more. */
export const maxDuration = 300;

const requestSchema = proposalRequestSchema.extend({ model: modelField });
/** As much of a request as `proposalProblem` needs: a script that is too long gets its own sentence, not that of a bad request. */
const sizeSchema = z.object({ sentences: z.array(z.object({ text: z.string() })), maxScenes: z.number().int() });

const wholeNumber = (min: number, max: number) => z.string().regex(/^\d+$/).transform(Number).pipe(z.number().min(min).max(max));
const estimateSchema = z.object({ chars: wholeNumber(1, PROPOSAL_LIMITS.chars), sentences: wholeNumber(1, PROPOSAL_LIMITS.sentences), model: modelField });

const badRequest = (error: string): NextResponse => NextResponse.json({ error }, { status: 400 });

/** GET `?chars=&sentences=&provider=&model=`: about what a proposal costs. Numbers only, so no text stands in an address. No model call. */
export async function GET(request: NextRequest) {
  const blocked = await refusedStudio('read');
  if (blocked) return blocked;
  const { provider, model, ...size } = Object.fromEntries(request.nextUrl.searchParams);
  const isNamed = provider !== undefined || model !== undefined;
  const parsed = estimateSchema.safeParse({ ...size, ...(isNamed ? { model: { provider, model } } : {}) });
  return parsed.success ? NextResponse.json(estimateProposal(parsed.data)) : badRequest('The numbers could not be read.');
}

/** The error response of a run; its text says what the run cost when an answer before the failure was paid for. */
async function withCost(response: NextResponse, costUsd: number | null): Promise<NextResponse> {
  const { error, ...rest } = (await response.json()) as { error: string };
  return NextResponse.json({ error: failedRunWords(error, costUsd), ...rest }, { status: response.status });
}

/**
 * POST `ProposalRequest`: a model says where scenes start and what they are called. `scenes: null`: no answer could be
 * used. Nothing is written to a file, and the sentences are not logged.
 */
export async function POST(request: NextRequest) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  const body: unknown = await request.json().catch(() => null);
  const size = sizeSchema.safeParse(body);
  const problem = size.success ? proposalProblem(size.data.sentences.map(({ text }) => text), size.data.maxScenes) : null;
  if (problem !== null) return badRequest(problem);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return badRequest('The sentences could not be read.');
  const choice = chooseModel(storedModel(parsed.data.model));
  if (choice instanceof NextResponse) return choice;
  const meter = await usageMeter();
  if (meter instanceof NextResponse) return meter;
  const started = Date.now();
  let usage: ModelUsage | null = null;
  try {
    const model = createChat(choice, proposalJsonSchema(), meter);
    ({ usage } = model);
    const { built, attempts } = await proposeScenes(model.chat, parsed.data);
    const { provider, model: modelId, costUsd, seconds } = modelReport(choice, usage, started);
    const answer: ProposalAnswer = { scenes: built?.value ?? null, answers: attempts.length, provider, model: modelId, costUsd, seconds };
    return NextResponse.json(answer);
  } catch (error) {
    return withCost(modelErrorResponse(error, choice), usage === null ? null : modelReport(choice, usage, started).costUsd);
  }
}
