# Start lesson: enrollment, progress and safe retries

Status: implementation of roadmap section 4, first bounded slice. This refines the frozen data/API specification without changing the retained-edition product decision.

## What a learner can do

Starting a lesson creates their enrollment and an in-progress record together. Their first start uses the course's current published edition. A learner already enrolled continues with their pinned edition. A request for a different edition is rejected instead of silently switching their workspace. Withdrawn courses and unpublished content cannot be started, including by the owner.

Starting an already completed lesson preserves completion, completion date, completion edition and the review flag. Starting an in-progress lesson preserves its progress revision. Each new accepted start updates activity and resume position and advances the workspace revision once. A missing section means resume at the lesson level and clears the previous section. Expanded milestones and navigation revision do not change; navigation revision protects that separate editable selection.

There is no learner UI yet. Notes, reflection answers, checklists, evidence, completion editing, explicit resume/navigation editing and imports are later slices.

## API and provider boundary

`POST /api/v1/lessons/start` accepts the strict command in `shared/contracts/start-lesson.ts`. It requires a bearer token, JSON content type, and an `Idempotency-Key` equal to `mutationId`. Bodies are limited to 4 KiB and share one timeout budget with Auth and the database call. UUIDs use lowercase canonical PostgreSQL spelling; bigint epochs and revisions are bounded decimal strings, never JavaScript numbers.

The backend verifies the token with Supabase Auth and calls `public.start_lesson(command jsonb)` with the public project key and that same token. Core SQL resolves the BuildTrail application identity through the existing provider hook. No service key is used by the application. Direct browser RPC callers receive the same validation, access checks and transaction guarantees.

Both transports return a fresh request ID. The HTTP layer supplies its own ID in the response and log; direct RPC calls receive a database-generated UUID. Request IDs never affect retry matching. Typed RPC failures are JSON results; the HTTP adapter maps them to 400/401/403/404/409/429/503. A successful Data API transport status alone does not mean `ok: true`.

## One transaction, one effect

The transaction locks the active profile, then the user's quota row, then existing enrollment and progress rows as needed. A course share lock keeps its publication pointer and visibility stable during the start. New enrollment insertion uses conflict handling and a subsequent row lock; the quota lock serializes the absent-row case.

Receipts are keyed by application user and mutation UUID across operations. A hash covers the operation name and validated canonical command, excluding credentials and request ID. An unexpired matching receipt returns the original acknowledgement without repeating the mutation; a different command using that ID is rejected. Success and receipt commit together. A failure never becomes a successful receipt.

A receipt lasts seven days. After expiry its key can be used again; clients should still generate a fresh mutation UUID for each new action. Replay checks active account access first and uses a separate request rate budget. It does not re-evaluate current course visibility, capacity or expected epoch: it acknowledges the earlier action. If the workspace epoch changed after that action, replay reports `workspaceChanged: true` and the current epoch so clients must refresh. It never returns private lesson text.

Before writing learner rows, the transaction checks content references, epoch, capacity and counter overflow. Expected failures return typed results so attempt accounting commits. Unexpected database failures roll back the entire transaction. A transport timeout can occur after a commit; retrying the same command and mutation ID resolves that uncertainty safely.

## Limits and storage

- `public.lesson_progress`: one record per learner/course/stable lesson. Active learners read only their own progress; browser insert/update/delete is denied. Completion requires both a timestamp and a matching lesson snapshot reference.
- `private.mutation_receipts`: bounded successful acknowledgement metadata, SHA-256 request hash and seven-day expiry. No note bodies, bearer tokens or signed links. An expiry index supports cleanup; each successful start removes at most 100 expired receipts for that account. Inactive-account cleanup remains an operational deployment task.
- `private.security_counters`: at most two token-bucket rows per application user, removed with the account. Study attempts allow 120/minute with a burst of 30. A separate request budget allows 240/minute with a burst of 60 and includes replays. The second budget is an implementation choice to satisfy the specification's bounded replay requirement; future endpoints must share these budgets.
- `private.user_quotas`: each inserted enrollment adds one to enrollment usage; each inserted progress row adds one to study usage. Existing progress and replays do not add usage. Limits remain 1,000 enrollments and 10,000 study records. Existing enrollment counts are backfilled during upgrade; no text bytes are added by starting lessons.

Counters use database time. Expected authenticated semantic failures consume attempt capacity; successful receipt replay consumes only the request budget. Body size and time limits protect this HTTP route, but production edge/abuse controls still belong in staging deployment and must also cover direct Data API calls. No deployed rate-control configuration is claimed here.

The Vercel entry point is `api/v1/lessons/start.ts`. At staging setup, set `NODEJS_HELPERS=0` so the handler owns raw request-body parsing and its byte limit; Vercel documents this opt-out in [Advanced Node.js Usage](https://vercel.com/docs/functions/runtimes/node-js/advanced-node-configuration). Verify the deployed streaming/body behavior during that section; only local Node HTTP is exercised here.

Application account deletion cascades progress, receipts and counters. Removing a login mapping retains application-owned work and prevents that identity from starting or replaying it. The owner has no special access to other learners' work.
