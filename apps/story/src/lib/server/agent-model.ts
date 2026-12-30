import { NextResponse } from 'next/server';
import { z } from 'zod';
import { costOf, ModelError, resolveChoice, type ModelChoice, type ModelUsage } from './models';
import { CATALOG, isSmall } from './models/catalog';
import { PROVIDERS } from './models/types';
import { usageFailure } from './usage/usage-meter';

/** The optional `model` field of an agent request: which provider and model to use for this run. */
export const modelField = z
  .object({ provider: z.enum(PROVIDERS), model: z.string().trim().max(120).optional() })
  .optional();

type RequestedModel = z.infer<typeof modelField>;

const isSmallRequest = (requested: RequestedModel): boolean => requested?.model !== undefined && isSmall({ provider: requested.provider, model: requested.model });

/** The model of a storyboard as it is asked for: one that is too small to be used any more gives way to the default. */
export const storedModel = (requested: RequestedModel): RequestedModel => (isSmallRequest(requested) ? undefined : requested);

/**
 * The model to call, or a 400 response when the request names a provider that has no key, or a small model: another one
 * in its place would cost many times as much without a word.
 */
export function chooseModel(requested: RequestedModel): ModelChoice | NextResponse {
  if (isSmallRequest(requested)) return NextResponse.json({ error: `"${requested?.model}" is too small to make a usable animation. Choose a larger model.` }, { status: 400 });
  const choice = resolveChoice(requested, process.env);
  if (choice) return choice;
  const label = requested ? CATALOG[requested.provider].label : 'This provider';
  return NextResponse.json({ error: `${label} has no key. Add it to apps/story/.env.local and restart the app.` }, { status: 400 });
}

/** The fields every agent response carries about the model call. */
export function modelReport(choice: ModelChoice, usage: ModelUsage, started: number) {
  return {
    provider: choice.provider,
    model: choice.model,
    usage,
    costUsd: costOf(choice, usage),
    seconds: Math.round((Date.now() - started) / 100) / 10,
  };
}

const STATUS: Record<ModelError['kind'], number> = {
  'no-key': 401,
  'rate-limit': 429,
  refused: 422,
  unreachable: 502,
  'bad-reply': 502,
  failed: 502,
};

/** A failure of a model, or a request that the credits do not allow, as `{ error, kind }` with a fitting status; no provider internals in the message. */
export function modelErrorResponse(error: unknown, choice: ModelChoice): NextResponse {
  const refused = usageFailure(error);
  if (refused !== null) return refused;
  const known = error instanceof ModelError ? error : new ModelError('failed', `The call to "${choice.model}" failed.`);
  return NextResponse.json({ error: known.message, kind: known.kind }, { status: STATUS[known.kind] });
}
