---
trigger: always_on
description: Mandatory git commit and push workflow after finishing any change
---

# Mandatory Git Commit & Push Workflow

**After finishing any change, always commit and push to git before reporting done.**

1. If the folder is not a git repository, run `git init` and `git branch -M main`, and verify `.gitignore` contains `node_modules`, `dist`, `.env`, `.env.*`, and `.DS_Store`.
2. Check `git remote -v`. If no `origin` remote exists, stop and ask the user for the repository URL (never invent one), then run `git remote add origin <url>`.
3. Run `npm run build` first and only commit if it passes cleanly.
4. Check staged/untracked files: never commit secrets, `.env` files, or `node_modules`. If any single file exceeds 50 MB, stop and tell the user before committing.
5. Run `git add -A` and commit with a clear conventional commit message (one logical change per commit).
6. Push with `git push origin <current-branch>` (or `git push -u origin main` on initial push). Never use `--force` or `--force-with-lease` unless the user explicitly asks.
7. If pushing fails (auth, missing remote, rejected), stop without retrying blindly, report the exact error, and state what action the user needs to take.
8. Include the commit hash and final `git status` / push output when reporting completion.
