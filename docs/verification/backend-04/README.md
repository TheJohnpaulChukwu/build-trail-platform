# Start lesson verification

This slice adds the first learner mutation. Starting a published lesson creates an enrollment and progress together, saves resume position, preserves a learner's edition and completed work, and makes retries safe. It does not add a reader UI or other save operations.

## Run it locally

Follow the root README's local setup, then apply the new migrations to your existing local database:

```sh
node scripts/supabase.mjs migration up --local
npm run test:integration
npm run test:start-lesson-concurrency
npm run verify
```

The tests create synthetic courses and users and remove them afterwards. They test the real HTTP handler, Supabase Auth, Data API and PostgreSQL; they do not import the original course or leave a demo course installed. Run database suites one at a time. `db:reset` is only for disposable local data.

For a manual call, start `npm run dev`. Use a valid local user bearer and IDs from an existing listed published course/lesson. The course edition must be the current edition for a first enrollment or the learner's existing pin. This JSON is an example shape, not installed course data:

```json
{
  "schemaVersion": 1,
  "mutationId": "11111111-1111-4111-8111-111111111111",
  "courseId": "22222222-2222-4222-8222-222222222222",
  "expectedWorkspaceEpoch": "0",
  "versionId": "33333333-3333-4333-8333-333333333333",
  "lessonId": "44444444-4444-4444-8444-444444444444"
}
```

Send it to `POST http://127.0.0.1:3001/api/v1/lessons/start` with `Authorization: Bearer <your local bearer>`, `Content-Type: application/json`, and `Idempotency-Key: 11111111-1111-4111-8111-111111111111`. For direct Supabase use, call `rpc("start_lesson", { command })` from a signed-in client using the public project key. Never use a service key for ordinary application calls.

The first success returns `ok: true`, `replayed: false`, progress `in_progress`, epoch `"0"`, workspace revision `"1"` and record revision `"1"`. Resend the exact same command/key: the original acknowledgement returns with `replayed: true` and a fresh request ID; counts and revisions do not change. Change the payload while retaining that key and expect `IDEMPOTENCY_MISMATCH`. A fresh key represents a new start and updates workspace activity. It does not downgrade completed progress.

`GET /api/v1/me` reports enrollment and study usage. Authorized `lesson_progress` and `enrollments` table reads show the caller's own persisted state; direct writes are denied. SQL RPC failures are typed JSON, so check `ok`, not just the Data API HTTP status.

## Evidence

`npm run verify` passed on this section's final runtime candidate, after a fresh local migration replay:

- 177 assembled single-statement migrations (23 new: 19 core, four provider grants).
- Eight tooling tests; formatting, lint, strict types and compilation passed.
- 140 unit tests and 44 real integration tests, including 19 new Start lesson scenarios.
- 172 Supabase pgTAP assertions, including 12 new RPC/grant boundary checks.
- Vanilla PostgreSQL 18: fresh/replay migrations, upgrade preservation of preferences/content/enrollment, enrollment usage backfill, progress constraints, actual core RPC start/replay/mismatch, and exact rate burst/refill/saturation boundaries.
- Controlled local PostgreSQL concurrency: three identical-key races, one distinct-key race and deletion-state exclusion, with actual `pg_blocking_pids` evidence. Both existing content freeze/edit orderings also passed.
- Coverage: 97.41% statements, 93.75% branches, 100% functions, 97.89% lines. Every per-file threshold passed.
- Generated database types were byte-identical before and after fresh replay (SHA-256 `d8f1f7c5e6ccad0e2ba342cd1eb50e6a6387530828ee959e4ac2626a4d74ba2b`).

Tests-first evidence: the HTTP route initially returned 404 instead of 401; the real RPC returned missing-function `PGRST202` instead of permission denial. Existing integration tests remained green at that point.

Runtime verification then caught an SQL local-variable qualification error that static review missed. An explicit block label fixed it; actual provider-neutral RPC tests now cover that path. Test harness fixes shortened PostgreSQL connection names below its 63-byte limit, batched fixture cleanup and prevented wall-clock refills from invalidating exhausted-budget tests. Separate deterministic SQL tests prove real refill behavior. None of these failed runs were counted as passing evidence.

The independent reviewer found no remaining blocking issues after those changes and receipt-constraint hardening. Reviewed RPC SHA-256: `c325823bb97108305d0ebde648a2eb7907cf769e97d27fe2c7deb42c4ffc4fcb`. Review supplements the executed checks; it is not human approval.

Remaining limits: no hosted deployment or OAuth-provider check, no reader UI or original-course import, no other learner-save endpoints. Staging must verify Vercel body handling, configure edge controls and plan expired-receipt cleanup for inactive accounts. See the [implementation decision](../../decisions/0005-start-lesson.md).
