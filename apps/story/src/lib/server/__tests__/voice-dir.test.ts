import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sharedVoiceDir } from '../voice-dir';

let tmp = '';
const at = (...parts: string[]) => path.join(tmp, ...parts);
const folder = (...parts: string[]) => {
  mkdirSync(at(...parts), { recursive: true });
  return at(...parts);
};
/** A worktree as `git worktree add` leaves it. */
const addWorktree = (name: string) => {
  const gitDir = folder('main', '.git', 'worktrees', name);
  writeFileSync(path.join(gitDir, 'commondir'), '../..\n');
  folder(name);
  writeFileSync(at(name, '.git'), `gitdir: ${gitDir.replaceAll('\\', '/')}\n`);
  return folder(name, 'apps', 'story');
};

beforeEach(() => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'voice-dir-'));
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

describe('the folder of the recordings', () => {
  it('is the one of the main checkout, also from another worktree', () => {
    const mainApp = folder('main', 'apps', 'story');
    const otherApp = addWorktree('other');
    expect(sharedVoiceDir(mainApp)).toBe(path.join(mainApp, 'scripts'));
    expect(sharedVoiceDir(otherApp)).toBe(path.join(mainApp, 'scripts'));
  });

  it("is the app's own when the main checkout does not have the app", () => {
    const otherApp = addWorktree('other');
    expect(sharedVoiceDir(otherApp)).toBe(path.join(otherApp, 'scripts'));
  });

  it("is the app's own when .git leads nowhere", () => {
    const app = folder('copy', 'apps', 'story');
    writeFileSync(at('copy', '.git'), 'gitdir: ../gone\n');
    expect(sharedVoiceDir(app)).toBe(path.join(app, 'scripts'));
  });
});
