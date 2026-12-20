# Git Workflow (Always Apply)

**After finishing any change, always commit and push to git before reporting done.**

Follow these steps every time:

1. If the folder is not a git repo, run `git init` and `git branch -M main`. Make sure there is a `.gitignore` containing `node_modules`, `dist`, `.env`, `.env.*`, `.DS_Store`.
2. Check `git remote -v`. If no `origin` exists, **stop and ask the user for the repository URL** (never invent one), then run `git remote add origin <url>`.
3. Run `npm run build` first. Only commit if it passes with zero errors.
4. Run `git add -A`, then commit with a clear conventional commit message (for example `feat(hero): replace hero image with looping video`). Keep one logical change per commit.
5. Push to the current branch with `git push origin <current-branch>` (use `git push -u origin main` the first time).
6. Report the commit hash along with the final `git status` and push output.

## Rules

- Never use `--force` or `--force-with-lease` unless explicitly instructed by the user.
- Never commit secrets, `.env` files, or `node_modules`.
- If any single file exceeds 50 MB, stop and inform the user before committing.
- If `git push` fails (authentication, missing remote, rejected push), do not retry blindly—show the exact error and tell the user what action is needed (for example signing in with `gh auth login` or configuring an SSH key).
