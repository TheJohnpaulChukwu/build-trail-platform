# Backend section 12: workspace read

The authenticated `read_workspace(target_course_id)` RPC returns a validated, self-only workspace descriptor without enrolling the learner or changing activity, revisions, quotas or receipts. It supplies the initial concurrency tokens needed before a save. No frontend or staging deployment is included.

## Try it

Use the public project key and current learner session, never an administrative key:

```ts
import { WorkspaceDescriptorSchema } from "../../../src/contracts/workspace-read.js";

const result = await supabase.rpc("read_workspace", {
  target_course_id: courseId,
});
if (result.error) throw result.error;
const workspace = WorkspaceDescriptorSchema.parse(result.data);
```

An existing enrollment returns its durable `versionId` even after publication changes or withdrawal. This permits navigation to retained private work; it does not authorize reading withdrawn content. Without an enrollment, only a listed course with an active published version supplies virtual defaults: epoch/workspace/navigation revisions `"0"`, null lesson/section/activity, and an empty expanded-milestone list. `versionId` is then the current active version. No enrollment is inserted, including for an owner.

The descriptor adds `versionId` and nullable `lastActivityAt` to the baseline workspace fields, matching the existing navigation contract. All bigint counters are decimal strings; timestamps use UTC with `Z`. A section requires a lesson, and expanded milestone IDs are distinct and bounded at 50. No account/provider IDs or course content are returned.

The core uses a stable statement snapshot and no row locks. A later save must still validate its epoch/revisions and readable edition; this read is not a reservation. Unknown, null or hidden courses without the caller's own enrollment share `P0002` / `Not found` (HTTP 404). Missing mappings, inactive/missing profiles or missing quota rows fail closed with `42501` (HTTP 403). Malformed UUID arguments are rejected by PostgreSQL. There is no caller-supplied user ID or owner bypass.

The provider wrapper sets `Cache-Control: no-store`, including handled not-found/account errors. Its inner exception block converts only the two expected core denials to PostgREST status/error bodies so the header setting is not rolled back. Unexpected errors propagate. Anonymous execution and direct execution of the core reader are revoked. A future browser adapter must preserve errors as unavailable state rather than treating them as an empty workspace; query cache lifecycle belongs to the frontend slice.

## Verification

Run `npm run test:integration -- tests/integration/workspace-read.test.ts`, `npx vitest run tests/unit/workspace-read.test.ts`, and the complete `npm run verify` with local Supabase running. Native PostgreSQL verifies the provider-neutral core independently; pgTAP verifies grants and stable/security-definer configuration. Integration uses real Auth and Data API with learner A/B, owner and anonymous callers.

Tests cover virtual non-writing defaults, exact values beyond JavaScript's safe integer range, maximum bigint, own version pins, publication changes, withdrawal, generic absence, account denial, private cache headers and strict DTO validation. New forward migrations add functions/grants only; existing tables and data are unchanged. Current execution evidence is recorded in `BUILD_LOG.md`; self-review is separate from human approval.

Local full verification passed in 139.79 seconds: 388 combined unit/integration tests (221 unit + 167 integration), 258 pgTAP assertions, 8 tooling tests, native PostgreSQL fresh/upgrade checks, both content-lock orderings and all 38 learner concurrency scenarios. Application coverage is 98.26% statements, 94.24% branches, 100% functions and 98.71% lines. The nine new integration tests and three new unit tests passed. Forward application and a fresh disposable reset both succeeded; generated types were reproducible. This is local evidence and self-review, not a hosted deployment or human approval.
