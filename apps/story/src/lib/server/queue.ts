/** The last change of each id that is under way. */
type Queues = Map<string, Promise<void>>;

/**
 * A queue per id: runs the changes of one id one after the other, also after one that failed. Never call it inside itself.
 * The map is on `globalThis` under `key`, because every route can have its own copy of this module.
 */
export function createQueue(key: string): <T>(id: string, change: () => Promise<T>) => Promise<T> {
  const symbol = Symbol.for(key);
  const queues = (): Queues => {
    const holder = globalThis as { [symbol: symbol]: Queues | undefined };
    return (holder[symbol] ??= new Map());
  };
  return <T>(id: string, change: () => Promise<T>): Promise<T> => {
    const all = queues();
    const result = (all.get(id) ?? Promise.resolve()).then(change);
    const done: Promise<void> = result
      .then(
        () => undefined,
        () => undefined,
      )
      .then(() => {
        if (all.get(id) === done) all.delete(id);
      });
    all.set(id, done);
    return result;
  };
}
