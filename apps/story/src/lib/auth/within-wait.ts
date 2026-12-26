/** How long a request waits for the Supabase project. Without a limit, auth-js tries about 25 seconds to renew an old session. */
export const ACCOUNT_WAIT_MS = 3000;

/** The answer of the call, or `fallback` when it fails or takes too long. The cookies stay, so a later request can try again. */
export async function withinWait<T>(call: () => Promise<T>, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ACCOUNT_WAIT_MS);
  });
  try {
    return await Promise.race([call(), tooLong]);
  } catch {
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}
