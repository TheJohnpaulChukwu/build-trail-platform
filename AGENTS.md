# BuildTrail implementation instructions

Read `docs/specifications/README.md`, the applicable implementation specification and `docs/decisions/0002-portable-application-identity.md` before changing a feature. The latter records the user-approved identity portability revision and supersedes conflicting identity details in the frozen baseline. `docs/specifications/planning/CLAUDE.md` governs engineering practices where they are not specific to Java, Spring, financial products, or unavailable organization tooling. The user explicitly approved this interpretation.

Follow `docs/coding-standards.md`: use KISS, straightforward control flow and clear names; avoid unnecessary abstractions or clever code. Add concise JSDoc/TSDoc comments where a class, function or interface needs its responsibility, invariants or lifecycle explained. Comments explain non-obvious intent, not obvious syntax. Preserve required security and concurrency guarantees.

Follow `docs/branching-and-commit-policy.md` for branch names, commit messages, PR scope, migrations and repository hygiene. The user explicitly adopted this policy for BuildTrail. Use meaningful conventional commit scopes and focused `feature/`, `fix/` or `chore/` branches, without a `codex` prefix. Each migration file must contain one top-level SQL statement; statements inside a function definition remain part of that single definition. Preserve the repository's SQL terminator convention. Canonical SQL lives in `database/migrations/core` and `database/migrations/providers/supabase`; run `npm run db:prepare` after editing it and `npm run db:check` to verify the assembled Supabase migrations.

Implement in bounded feature sections. For each section, write meaningful tests, run the relevant local checks, review the complete change, fix findings, and commit only verified work. Do not push to origin or deploy without explicit user authorization. Keep the user informed during work and update `BUILD_LOG.md` with scope, decisions, actual test results and unresolved limitations.

Use strict TypeScript and validate untrusted runtime data at boundaries. Keep ordinary application requests on the public project key plus the verified caller token. Administrative credentials belong only in explicitly trusted tooling/test fixtures; never expose or log tokens or personal data. Browser database writes require approved RPC boundaries; preserve RLS and explicit grants.

Run `npm run verify` with local Supabase running for backend/database changes. Regenerate `shared/contracts/database.types.ts` using `npm run db:types` after schema changes and verify it is reproducible. Integration tests use actual local dependencies. Record blocked checks honestly rather than replacing them with mocks or declaring them passed.

Treat `docs/specifications` as an immutable, hashed planning baseline. Record implementation clarifications in decision documents and obtain direction for substantive product changes. Do not edit source snapshots merely to satisfy formatting.

## Default: single-agent feature loop

Use one agent for coding, testing and review in separate passes. This supersedes the earlier standing authorization to delegate feature work. Do not spawn subagents unless the user explicitly requests multi-agent mode for the task or explicitly restores it as the default. Complexity alone is not authorization to delegate.

Start each bounded task from `docs/roadmap.md` and define acceptance criteria. For behavior changes, obtain meaningful failing test evidence before implementation. Implement the smallest clear solution, then verify success, denial, boundary and concurrency cases as applicable using the required real dependencies. Review the stable complete diff against requirements, security, correctness and KISS; fix findings and rerun affected checks before committing. Describe this honestly as self-review, not independent review. Human review remains separate.

Keep the existing test requirements: single-agent mode does not remove unit tests, integration tests, database checks, coverage gates or `npm run verify` for backend/database work. Keep progress visible in chat and `BUILD_LOG.md`, with concise updates and summaries of test results rather than repeated large logs. Read only relevant files and reuse established context.

After three unsuccessful repair rounds on the same blocker, report the evidence and decide whether more investigation is useful; do not loop indefinitely or label failed work complete. Ask the user only for unresolved product decisions, missing external inputs or actions outside existing authorization. Pushing, merging and deployment still require explicit authorization.

## Optional: multi-agent feature loop

The previous mode remains available through the preserved `.codex/agents` definitions. `.codex/config.toml` disables subagents by default. If the user requests multi-agent mode, enable `[agents].enabled` for that mode and use the coder, independent tester and read-only reviewer with the primary agent coordinating. A request for one task does not change the default for later tasks; restore the disabled setting afterwards unless the user explicitly makes multi-agent mode the default. Start a new session if the client needs to reload configuration. The current chat must honor the user's selected mode immediately regardless of configuration reload behavior.

Assign non-overlapping file ownership and concise acceptance criteria. Prepare tests and implementation concurrently where useful, but obtain meaningful failing behavior evidence before implementation. Review a stable candidate and repeat affected checks after fixes. Only the coordinator runs shared database resets, migrations, integration suites and commits; never run competing database tests or overwrite another agent's files.

Use `.codex/agents` definitions where supported. For explicit spawning, use the configured model/effort and pass the role instructions; do not assume custom definitions load automatically in an existing session. Keep briefs/results concise and scoped. Tests and reviews must identify the candidate they cover. Agent review does not replace required human review or authorize pushes, merges or deployments.

## Repository modules

Follow [decision 0016](docs/decisions/0016-repository-modules.md), the user-approved replacement for frozen specification paths. Browser code/config/tests live in `frontend/`, server code/API entries/tests in `backend/`, contracts in `shared/`, and all database assets in `database/`. Keep one root npm package and lockfile. Run commands from the repository root; use `scripts/supabase.mjs` so the CLI selects `database/` as its workdir.
