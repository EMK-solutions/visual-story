import type { PaidRequest, UsageMeter } from '../usage-meter';

export interface RecordedOperation {
  request: PaidRequest;
  paid: number[];
}

/** For tests: writes down each operation and what was paid in it. */
export function recordingMeter(): { meter: UsageMeter; operations: RecordedOperation[] } {
  const operations: RecordedOperation[] = [];
  return {
    operations,
    meter: {
      run: (request, work) => {
        const paid: number[] = [];
        operations.push({ request, paid });
        return work((micros) => paid.push(micros));
      },
    },
  };
}
