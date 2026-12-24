import { NextResponse } from 'next/server';

/** Paid requests to a model or voice service are counted here (ADR-021). Every one of them runs inside a meter. */

export type UsageFeature = 'model' | 'voice' | 'transcription';

export interface PaidRequest {
  feature: UsageFeature;
  /** The most it can cost. 0: free, not counted. Null: no known price. */
  mostMicros: number | null;
  details: { provider: string; model: string };
}

/** `work` calls `paid` as soon as a cost is certain, also before it throws. Several calls add up. */
export interface UsageMeter {
  run<T>(request: PaidRequest, work: (paid: (costMicros: number) => void) => Promise<T>): Promise<T>;
}

export type UsageErrorKind = 'limit' | 'not-checked' | 'no-price';

/** The request was not started. The message is for the page. */
export class UsageError extends Error {
  readonly kind: UsageErrorKind;

  constructor(kind: UsageErrorKind, message: string) {
    super(message);
    this.name = 'UsageError';
    this.kind = kind;
  }
}

export const notChecked = (): UsageError =>
  new UsageError('not-checked', 'Your credits could not be checked, so nothing was started. Try again in a moment.');

const STATUS: Record<UsageErrorKind, number> = { limit: 402, 'not-checked': 503, 'no-price': 400 };

export function usageAnswer({ message, kind }: UsageError): NextResponse {
  return NextResponse.json({ error: message, kind }, { status: STATUS[kind] });
}

/** The answer for a UsageError, `{ error, kind }`: 402, 503 or 400. Null for any other error. */
export function usageFailure(error: unknown): NextResponse | null {
  return error instanceof UsageError ? usageAnswer(error) : null;
}

/** Counts nothing. For a dev server without the log-in, and for tests. */
export const FREE_METER: UsageMeter = { run: (_request, work) => work(() => {}) };
