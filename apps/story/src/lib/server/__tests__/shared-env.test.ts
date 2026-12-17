import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadSharedEnv, sharedEnvFile } from '../shared-env';
import { mainAppDir } from '../voice-dir';

let tmp = '';
const at = (...parts: string[]) => path.join(tmp, ...parts);
const folder = (...parts: string[]) => {
  mkdirSync(at(...parts), { recursive: true });
  return at(...parts);
};
/** The main checkout, with `.git` as a folder. */
const mainCheckout = () => {
  folder('main', '.git');
  return folder('main', 'apps', 'story');
};
/** A worktree as `git worktree add` leaves it. */
const addWorktree = (name: string) => {
  const gitDir = folder('main', '.git', 'worktrees', name);
  writeFileSync(path.join(gitDir, 'commondir'), '../..\n');
  folder(name);
  writeFileSync(at(name, '.git'), `gitdir: ${gitDir.replaceAll('\\', '/')}\n`);
  return folder(name, 'apps', 'story');
};
const NO_ENV = {};

beforeEach(() => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'shared-env-'));
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

describe('sharedEnvFile', () => {
  it('is null in the main checkout', () => {
    expect(sharedEnvFile(mainCheckout(), NO_ENV)).toBeNull();
  });

  it("is the main checkout's .env.local in a worktree without one of its own", () => {
    const mainApp = mainCheckout();
    expect(sharedEnvFile(addWorktree('other'), NO_ENV)).toBe(path.join(mainApp, '.env.local'));
  });

  it('is null in a worktree with a .env.local of its own', () => {
    mainCheckout();
    const app = addWorktree('other');
    writeFileSync(path.join(app, '.env.local'), 'A=1\n');
    expect(sharedEnvFile(app, NO_ENV)).toBeNull();
  });

  it('is null outside git', () => {
    expect(sharedEnvFile(folder('copy', 'apps', 'story'), NO_ENV)).toBeNull();
  });

  it('is the file STORY_ENV_FILE names, in each case', () => {
    const named = at('keys.env');
    const env = { STORY_ENV_FILE: named };
    const mainApp = mainCheckout();
    const worktree = addWorktree('other');
    const withOwn = addWorktree('own');
    writeFileSync(path.join(withOwn, '.env.local'), 'A=1\n');
    for (const app of [mainApp, worktree, withOwn, folder('copy', 'apps', 'story')]) expect(sharedEnvFile(app, env)).toBe(named);
  });
});

describe('loadSharedEnv', () => {
  it('sets the names that are not set, and returns their names only', () => {
    const mainApp = mainCheckout();
    writeFileSync(path.join(mainApp, '.env.local'), 'A=1\nB="two words"\n');
    const app = addWorktree('other');
    const fresh: Record<string, string | undefined> = {};
    expect(loadSharedEnv(app, fresh)).toEqual(['A', 'B']);
    expect(fresh).toEqual({ A: '1', B: 'two words' });
    const withA: Record<string, string | undefined> = { A: 'mine' };
    const added = loadSharedEnv(app, withA);
    expect(added).toEqual(['B']);
    expect(added.join()).not.toContain('two words');
    expect(withA).toEqual({ A: 'mine', B: 'two words' });
  });

  it('changes nothing when the file is missing', () => {
    mainCheckout();
    const env: Record<string, string | undefined> = { A: 'mine' };
    expect(loadSharedEnv(addWorktree('other'), env)).toEqual([]);
    expect(env).toEqual({ A: 'mine' });
  });
});

describe('mainAppDir', () => {
  it("is the main checkout's app folder for a worktree, and null in the main checkout", () => {
    const mainApp = mainCheckout();
    expect(mainAppDir(addWorktree('other'))).toBe(mainApp);
    expect(mainAppDir(mainApp)).toBeNull();
  });
});
