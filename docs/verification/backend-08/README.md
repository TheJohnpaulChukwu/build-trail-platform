# Lesson evidence: verification and local use

This is the private evidence-save backend, with no editor UI yet. Evidence is plain-text self-report, independent of lesson completion. [Decision 0009](../../decisions/0009-lesson-evidence.md) records transaction, privacy and transport rules.

## Try it locally

Start local Supabase with `npm run db:start` and apply pending migrations with `node scripts/supabase.mjs migration up --local`. Use an authenticated client with the public project key and learner session. Supply actual course/lesson IDs from the enrolled published snapshot; test fixtures are removed after verification.

```ts
import {
  SaveEvidenceCommandSchema,
  SaveEvidenceResultSchema,
} from "./src/contracts/lesson-evidence.js";

const command = SaveEvidenceCommandSchema.parse({
  schemaVersion: 1,
  mutationId: crypto.randomUUID(),
  courseId,
  lessonId,
  expectedWorkspaceEpoch: "0",
  expectedRevision: "0",
  body: "I ran the acceptance cases locally and recorded the results.",
});
const response = await client.rpc("save_evidence", { command });
if (response.error) throw new Error("Evidence save unavailable");
const acknowledgement = SaveEvidenceResultSchema.parse(response.data);
```

Use revision `"0"` only for absent evidence and use the current workspace epoch. Later edits use the evidence revision, independently of note/progress revisions. Retry uncertain outcomes with the identical command/mutation ID. Preserve drafts and reconcile on `CONFLICT` or `WORKSPACE_CHANGED` instead of blindly overwriting newer work. Check `ok` even when HTTP succeeds.

Read with `client.from("lesson_evidence").select("body, revision::text, updated_at").eq("course_id", courseId).eq("lesson_id", lessonId).maybeSingle()`. RLS allows only the active learner's own rows. Casting revisions to text preserves bigint precision. Clear with an empty body; the record remains. Responses and receipts contain metadata only, never the body.

## Evidence and checks

Initial tests failed for the missing contract and missing real RPC (`PGRST202` instead of anonymous permission denial). Tests exercise exact Unicode and maximum escaped payloads, strict envelopes, A/B/owner/anonymous privacy, direct-write denial, inactive/unlinked access, retained editions and withdrawal, epoch/revision/retry behavior, quotas, overflow and rate accounting. A dedicated scenario proves that adding and clearing evidence preserves both an existing note and completed progress.

Controlled SQL sessions observe actual quota lock waits for competing evidence/reflection text and same-evidence edits, plus deletion blocking. Earlier note/reflection and content concurrency checks remain. Vanilla PostgreSQL executes the RPC and checks constraints, grants, accounting and deletion without Supabase. The upgrade harness preserves existing notes, reflections and quota totals across the evidence migrations.

Fresh replay/type reproducibility, final counts and coverage are recorded in `BUILD_LOG.md`. Review is single-agent self-review. Run `npm run verify` for all required checks. Focused development tests invoke Vitest directly with local credentials supplied in memory because the integration wrapper still ignores file arguments. Hosted body allowances, OAuth and production edge controls remain staging work.
