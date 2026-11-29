# Lesson status and review verification

This slice adds callable backend endpoints, without a learner UI. Behavior and transaction rules are in [decision 0006](../../decisions/0006-lesson-progress.md).

## Evidence

Before implementation, the status HTTP test failed with 404 instead of 401 and the real anonymous RPC test failed with missing-function `PGRST202` instead of permission denial `42501`. The first live implementation run exposed an incorrectly qualified SQL parameter; the correction is exercised by both the real Supabase suite and vanilla PostgreSQL RPC tests.

Focused tests cover completion/reversal, preservation of independent fields, absent records, no-ops, stale epochs/revisions, cross-operation retries, retained editions, withdrawal, account access, strict HTTP/RPC validation, quotas, rate accounting, overflow and concurrent requests. Controlled SQL sessions observe actual lock waits for status/review conflicts, start/edit key reuse and deletion blocking. Existing start and content concurrency checks remain in the required verification command.

Core upgrade checks preserve an existing completed record, review flag, revision, enrollment and quota through the new migrations. Both core and Supabase fresh migration replay, generated type reproducibility, coverage and full verification results are recorded in `BUILD_LOG.md` when executed. Review is single-agent self-review, not independent or human review.

## Try the API locally

Use `npm run db:start`, apply pending migrations with `node scripts/supabase.mjs migration up --local`, configure the local environment as in the [previous section](../backend-04/README.md), then run `npm run dev:api`. Use real published course/lesson IDs and a signed-in learner's bearer token; the test fixtures are removed after tests.

Send `POST /api/v1/lessons/status` with `Authorization: Bearer <token>`, `Content-Type: application/json`, and `Idempotency-Key` equal to a fresh `mutationId`:

```json
{
  "schemaVersion": 1,
  "mutationId": "11111111-1111-4111-8111-111111111111",
  "courseId": "22222222-2222-4222-8222-222222222222",
  "versionId": "33333333-3333-4333-8333-333333333333",
  "lessonId": "44444444-4444-4444-8444-444444444444",
  "expectedWorkspaceEpoch": "0",
  "expectedRevision": "0",
  "status": "completed"
}
```

Use the last acknowledged revision (for example `"1"` after Start lesson), or `"0"` only when the record is absent. A new enrollment uses epoch `"0"`; existing work must use its current epoch and pinned edition. Successful responses include completion metadata, review flag and authoritative record/workspace revisions.

To set a review flag, send the same common fields to `POST /api/v1/lessons/review`, omit `versionId` and `status`, and add `"needsReview": true`. Use a new mutation ID and the returned revision. Retry an uncertain request with its original ID and identical body. A 409 `CONFLICT` or `WORKSPACE_CHANGED` requires refreshing and reconciling; changing expected revisions blindly defeats conflict protection.

For an automated local example that provisions real Auth users and content, run `npm run test:integration`. The current runner ignores file-filter arguments and runs the full integration suite. Focused development runs invoked Vitest directly with loopback Supabase credentials supplied in memory from CLI status; no secrets were saved. `npm run verify` still runs unit tests separately and again in coverage; this slice leaves that existing behavior intact.
