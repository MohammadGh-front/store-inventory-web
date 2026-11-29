# Instructions for AI agents

These rules apply to every AI agent (Copilot, Codex, Claude, and others) working in this repository.

1. **Read [README.md](README.md) fully before doing anything.** It is the single source of truth: the plan, decisions log (§15), open questions (§14), and the required process (§16).
2. **Ask before you build.** Frame every implementation step as numbered questions to the owner (@MohammadGh-front), wait for the answers, and record them as decisions in README §15. Never assume missing requirements.
3. **Golden rule: Git Delivery Workflow (README §4.4).**
   - **Never push directly to `main`.**
   - Always work on a feature branch: `feat/...` or `fix/...`.
   - Commit, push the branch, and open a pull request with `gh pr create`.
   - Wait for CI with `gh pr checks --watch`. Never merge a failing PR, and never bypass CI.
   - Merge only with `gh pr merge --squash --delete-branch`.
   - Then update the local `main`: `git checkout main; git pull origin main`.
4. Before pushing, run the same checks CI runs (README §16, step 10).
5. Keep README.md updated after every major step: status line, §11–§16.
6. Never commit secrets. `.env` is git-ignored; document new variables in `.env.example`.
7. Confirm with the owner before destructive or externally visible actions: repository settings, force pushes, data migrations, and deployments.
