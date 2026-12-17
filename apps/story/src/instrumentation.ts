/**
 * Runs once when the server starts. In another worktree of the repository the app has no `.env.local`
 * of its own: it reads the main checkout's for the names it does not set (FA P6.2a). Nothing is logged.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { loadSharedEnv } = await import('@/lib/server/shared-env');
  loadSharedEnv(process.cwd(), process.env);
}
