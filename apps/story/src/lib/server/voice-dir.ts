import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

/**
 * The folder of the recordings: `scripts/` of the app in the main checkout, also
 * when the app runs from another worktree of the repository. Recordings are not
 * in git, so a copy of the app would otherwise see only those made in it, and
 * they would be lost with the worktree. Without git, or when the main checkout
 * has no such app: the app's own `scripts/`.
 */
export function sharedVoiceDir(appDir: string): string {
  return path.join(mainAppDir(appDir) ?? appDir, 'scripts');
}

/** The same app folder in the main checkout, or null (no git, already the main checkout's, or no such folder there). */
export function mainAppDir(appDir: string): string | null {
  const root = checkoutRoot(appDir);
  const main = root && mainCheckout(root);
  if (!root || !main || main === root) return null;
  const mainApp = path.join(main, path.relative(root, appDir));
  return existsSync(mainApp) ? mainApp : null;
}

/** The nearest folder, upwards, that holds `.git`. */
function checkoutRoot(from: string): string | null {
  if (existsSync(path.join(from, '.git'))) return from;
  const parent = path.dirname(from);
  return parent === from ? null : checkoutRoot(parent);
}

/** In an added worktree `.git` is a file that names its git folder, and `commondir` in there leads to the main one. */
function mainCheckout(root: string): string | null {
  const dotGit = path.join(root, '.git');
  try {
    if (statSync(dotGit).isDirectory()) return root;
    const named = /^gitdir:\s*(.+)$/m.exec(readFileSync(dotGit, 'utf8'))?.[1].trim();
    if (!named) return null;
    const gitDir = path.resolve(root, named);
    const common = path.resolve(gitDir, readFileSync(path.join(gitDir, 'commondir'), 'utf8').trim());
    return path.basename(common) === '.git' ? path.dirname(common) : null;
  } catch {
    return null;
  }
}
