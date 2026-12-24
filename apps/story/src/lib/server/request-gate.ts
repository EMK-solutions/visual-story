/** How long a service that refused a request because of its limit is left alone. */
export const LIMIT_WAIT_MS = 65_000;
export const MAX_LIMIT_WAITS = 3;

/** A request that waited when the run was stopped. */
export class GateStopped extends Error {
  constructor() {
    super('The run was stopped.');
    this.name = 'GateStopped';
  }
}

export interface RequestGate {
  run<T>(request: () => Promise<T>): Promise<T>;
  /** Ends every wait, now and later, with `GateStopped`. A request that is under way goes on. */
  stop(): void;
}

interface Wait {
  ended: Promise<void>;
  end: () => void;
}

/**
 * All requests of one run go through one gate. A request refused because of the service's limit waits and is repeated
 * by itself; the wait holds up all of them. After `MAX_LIMIT_WAITS` waits without a success the next refusal is thrown.
 */
export function createRequestGate({ isLimit, onWaiting }: { isLimit: (error: unknown) => boolean; onWaiting: (isWaiting: boolean) => void }): RequestGate {
  let wait: Wait | null = null;
  let waitsInRow = 0;
  let isStopped = false;

  const startWait = (): void => {
    let resolve = (): void => undefined;
    const ended = new Promise<void>((done) => {
      resolve = done;
    });
    const end = (): void => {
      clearTimeout(timer);
      wait = null;
      onWaiting(false);
      resolve();
    };
    const timer = setTimeout(end, LIMIT_WAIT_MS);
    wait = { ended, end };
    waitsInRow += 1;
    onWaiting(true);
  };

  const waitForEnd = async (): Promise<void> => {
    // Another wait can have started before this request goes on.
    while (wait !== null) await wait.ended;
    if (isStopped) throw new GateStopped();
  };

  /** After a refusal: joins the wait of now or starts one; throws when waiting makes no sense any more. */
  const waitAfter = async (refusal: unknown): Promise<void> => {
    if (isStopped) throw new GateStopped();
    if (wait === null) {
      if (waitsInRow >= MAX_LIMIT_WAITS) throw refusal;
      startWait();
    }
    await waitForEnd();
  };

  return {
    async run<T>(request: () => Promise<T>): Promise<T> {
      if (wait !== null) await waitForEnd();
      for (;;) {
        try {
          const answer = await request();
          waitsInRow = 0;
          return answer;
        } catch (error) {
          if (!isLimit(error)) throw error;
          await waitAfter(error);
        }
      }
    },
    stop(): void {
      isStopped = true;
      wait?.end();
    },
  };
}
