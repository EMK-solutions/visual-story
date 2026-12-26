---
name: ship-to-dev
description: Ship the current working-tree changes into the dev branch end to end — create a feature branch, commit in Conventional Commits, push, open a PR into dev, wait for CI, squash-merge, delete the branch locally and on GitHub, then check out dev and sync it with origin. Run only when the user types /ship-to-dev.
disable-model-invocation: true
---

# Ship to dev

Typing `/ship-to-dev` asks for the whole flow, **including the squash-merge into `dev`**. Don't merge into `main`; it's out of scope. Any text after the command (for example `/ship-to-dev fix the camera clamp`) is a hint for the branch name, the commit messages and the PR title.

Stop and report, without merging, when any of these happens:
- there is nothing to commit;
- a file looks like a secret (`.env*`, credentials, `.claude/settings.local.json`);
- `pnpm check` fails;
- CI fails;
- the PR isn't mergeable.

## 1. Check the tree

1. Run `git status --short` and `git branch --show-current`, then `git fetch origin`.
2. If the current branch is `dev` (or `main`), the work needs a feature branch (step 2). If it's already a `type/short-description` branch, keep it.
3. Make sure local `dev` isn't behind `origin/dev`. If it is, the branch will be cut from an old base; mention it in the PR, and stop if the PR turns out not to be mergeable.
4. Run `pnpm check`. If it fails because Next's generated route types still list a deleted route (`.next/types/validator.ts ... Cannot find module`), run `npx next typegen` in `apps/web` and check again. Any other failure: stop.

## 2. Branch and commit

1. Create the branch: `git checkout -b <type>/<short-description>`. Types are `feat fix refactor docs test chore perf ci style` (see the Git rules in `AGENTS.md`).
2. Commit in small, focused **Conventional Commits** (`type(scope): description`), grouped by area. For example: engine (`story`), web app (`web`), docs (`docs`). Don't mix a refactor with a feature. Stage paths explicitly. Never stage secrets.
3. End every commit message with the attribution lines the session gives for commits.

## 3. Push and open the PR

1. `git push -u origin <branch>`
2. `gh pr create --base dev --head <branch> --title "<type(scope): summary>" --body-file -`. The body has:
   - **Summary**: what changed, grouped by area;
   - **Test plan**: a checklist of what was actually run (`pnpm check`, pages checked in the browser), ticked only when done;
   - the attribution line the session gives for PR descriptions.
3. Report the PR link, using the repository from `gh pr view --json url` (`EMK-solutions/visual-story`).

## 4. Wait for CI, then squash-merge

1. Wait once for the checks: `gh pr checks <number> --watch --fail-fast` (timeout about 10 minutes). CI runs `pnpm test`, `pnpm typecheck`, `pnpm lint` and `pnpm build`, and beside them `pnpm test:db` (`.github/workflows/ci.yml`).
2. If a check fails, stop. Show the failing job (`gh run view <run-id> --log-failed`) and leave the PR open.
3. If everything passes, run `gh pr merge <number> --squash --delete-branch`.
4. Confirm with `gh pr view <number> --json state,mergeCommit`. The state should be `MERGED`.

## 5. Delete the branch everywhere

`gh pr merge --delete-branch` doesn't always delete the remote branch (seen while the remote still used the old, redirected repo URL). Always check:

1. `git ls-remote --heads origin <branch>`. If it prints a line, run `git push origin --delete <branch>`.
2. `git branch -D <branch>` if the local branch still exists. It's safe after a confirmed merge: the squash commit is on `dev`.
3. `git fetch --prune origin`

## 6. Sync dev

1. `git checkout dev`
2. `git pull --ff-only origin dev`. If it can't fast-forward, stop and report; don't reset or force anything.
3. Confirm with `git log --oneline -1` (the squash commit) and `git status -sb`, which should show `dev...origin/dev` with nothing ahead or behind.

## 7. Report

In a few lines: the PR link, the merge commit, the CI result, that the branch is gone locally and on GitHub, and that `dev` is in sync. Mention anything skipped or not verified.
