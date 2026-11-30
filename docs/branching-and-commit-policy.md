# Branching And Commit Policy

## Branch Naming
- Use `feature/...` for feature implementation work.
- Use `fix/...` for bug fixes and behavior corrections.
- Use `chore/...` for config, ops, environment, or maintenance work.
- Do not add a `codex` prefix or suffix to branch names unless explicitly required.

## PR Shape
- Prefer small, reviewable PRs.
- Break large work into isolated units where possible.
- Stacked PRs are fine, but each PR should still make sense on its own.
- Keep one main concern per PR where practical.

## PR Description Format

Write descriptions for a reviewer who has not read the chat. Follow the structure used in [PR #4](https://github.com/TheJohnpaulChukwu/build-trail-platform/pull/4), [PR #5](https://github.com/TheJohnpaulChukwu/build-trail-platform/pull/5) and [PR #6](https://github.com/TheJohnpaulChukwu/build-trail-platform/pull/6). Be specific and complete; do not reduce a feature PR to a short change list and test totals.

Start with the concrete problem and resulting user behavior. Include a before/after or realistic usage example when it clarifies the change. Then use these sections:

- **What changed:** Describe the implementation and why it supports the behavior. Cover relevant APIs/contracts, storage/migrations, permissions, concurrency/retries, quotas and documentation. Explain meaningful invariants rather than listing every changed file.
- **Verification:** State the exact checks run and their actual outcomes. Include relevant unit/integration/database counts, coverage, fresh/upgrade and concurrency checks, generated-artifact reproducibility, and meaningful test-first evidence. Distinguish local results from remote CI, self-review from independent/human review, and checks before versus after final changes. Record failed, blocked or unrun checks honestly; never copy evidence from another PR.
- **Review focus:** Identify the invariants, tradeoffs, security boundaries and failure cases that deserve attention. Explain material risks or limitations with concrete behavior. Omit this section only when there is no special review concern.
- **Scope and trying it:** State what the slice delivers, relevant deferred work and deployment/staging status. Link runnable examples, verification instructions, decisions and schema documentation using full GitHub URLs that resolve for the reviewer.

Use this template as a starting point; replace placeholders with evidence and remove inapplicable prompts:

```markdown
[Problem and resulting behavior, followed by a concrete example where useful.]

## What changed

- [Change, purpose and relevant behavior/invariant.]

## Verification

[Commands/checks and actual results for this candidate. Relevant counts, coverage,
concurrency/migration evidence and review method. Separate local checks from CI.]

## Review focus

[Specific correctness/security concerns, tradeoffs and limitations.]

## Scope and trying it

[Delivered scope, deferred work, deployment status and links to runnable guidance.]
```

For visual/design changes, include relevant images in the PR description. Prefer screenshots of the implemented UI, including desktop/mobile or before/after views where useful. Label prototype/reference images explicitly; never present them as implementation or verification evidence. If browser capture is blocked, record the limitation.

Scale detail to the change: a documentation-only PR may be brief, while a backend slice needs enough behavioral and verification detail to assess it. Keep the title and body aligned with the final diff. Omit conversational history and abandoned approaches unless they explain a remaining tradeoff. Updating a description does not authorize pushing, merging or deploying.

## Commit Message Style
- Use conventional commit style:
  - `feat(scope): ...`
  - `fix(scope): ...`
  - `chore(scope): ...`
- Scope should be meaningful and tied to the area changed.
- Commit messages should be concise and specific.

Examples:
- `feat(acceptance): resolve routing at acceptance`
- `fix(cdc): reduce staging consumer concurrency`
- `chore(config): align staging cdc bootstrap servers`

## Migration Conventions
- Follow the existing migration convention exactly.
- One statement per migration file.
- Do not add a trailing `;` at the end of the migration file unless the repo already does so for that migration type.
- Keep migration files narrowly scoped.

## Repo Hygiene
- Do not push incidental local helper scripts unless they are intentionally part of the change.
- Remove accidental local-only files from PRs.
- Keep comments and docs product-clear and easy to understand.
- Prefer clean, isolated diffs over mixed incidental refactors.

## Review Expectations
- Optimize for reviewer clarity.
- Changes should be easy to explain in business and technical terms.
- Avoid over-abstraction unless it clearly pays for itself.
- Preserve backward-compatible behavior where that is the expected product outcome.

## Practical Working Pattern
1. Branch from the correct base.
2. Keep the branch focused.
3. Commit in coherent units.
4. Rebase or merge from `main` as needed to keep the branch current.
5. Push only intended files.
6. Prepare a complete PR description using the PR Description Format above; check every claim and link against the final diff and recorded verification.
