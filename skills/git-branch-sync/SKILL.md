---
name: git-branch-sync
description: Safely switch branches, bring a feature/fix branch up to date with deploy or master, undo commits while keeping changes, and resolve merge conflicts in the user's repos (JewelAI branches like geometry-shoulderFix, fix/*, geometry-cost-optimization off `deploy`; master is the PR base). Use when asked to "switch to branch X and get the latest from deploy", "update this branch", "merge deploy into X", "undo the last commit but keep changes", "resolve these conflicts". Not for code review (use /code-review).
metadata:
  type: project
  branches: deploy (active integration/deploy branch), master (PR base), feature + fix/* branches
---

# Git Branch Sync

Everyday branch work, with safety checks before anything that can lose work.

## Before every operation

```bash
git status --short          # uncommitted work?
git branch --show-current
git fetch --all --prune
```

If the working tree has changes, **stop and ask** whether to commit them, stash them (`git stash push -u -m "<why>"`) or carry them over. Never drop them silently.

## Switch to a branch and update it from deploy

The usual request is "switch to geometry-shoulderFix, get latest from deploy, update this branch."

```bash
git switch geometry-shoulderFix
git pull --ff-only                       # catch up with its own remote first
git log --oneline HEAD..origin/deploy    # show what's incoming
git merge origin/deploy                  # default: merge, not rebase
```

- **Merge by default.** These branches are pushed and shared, so rebasing them rewrites public history. Rebase only when the user asks **and** the branch hasn't been pushed.
- Update from `origin/deploy`, not the local `deploy`, which may be stale.
- Afterwards, report how many commits came in, whether it fast-forwarded or made a merge commit, and any conflicts. Push only when the user asks.

## Conflicts

1. `git diff --name-only --diff-filter=U` lists the conflicted files.
2. For each hunk, read **both** sides and understand what each branch meant. Don't simply take "ours" or "theirs". In `src/app/api/generate/route.ts`, keep the investigation comments from both sides.
3. Run lint/build (`npm run lint`, `npm run build`, or `uv run pytest`) before `git add` + `git commit`.
4. If it gets messy, `git merge --abort` gets you back to the start. Offer it.

## Undo

| Want | Command |
|---|---|
| Undo last commit, keep changes **staged** | `git reset --soft HEAD~1` |
| Undo last commit, keep changes unstaged | `git reset HEAD~1` |
| Undo a commit that's already pushed | `git revert <sha>` (new commit; no history rewrite) |
| Fix last commit's message (not pushed) | `git commit --amend` |

Before any reset, check whether the commit has been pushed: `git branch -r --contains HEAD`. If it has, recommend `revert` instead.

## Always confirm first

`reset --hard`, `push --force` (use `--force-with-lease` if ever needed), deleting a branch, `clean -fd`, rebasing a pushed branch. Never force-push `deploy` or `master`. Commit or push only when the user asks.
