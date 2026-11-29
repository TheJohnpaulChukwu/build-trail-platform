# Checklist answers: verification and local use

This is the per-item checklist backend, with no checklist UI yet. Checking an item never automatically completes the lesson. [Decision 0010](../../decisions/0010-checklist-answers.md) records storage, identity and transaction rules.

## Try it locally

Start local Supabase with `npm run db:start` and apply pending migrations with `node scripts/supabase.mjs migration up --local`. Use an authenticated client configured with the public project key and learner session. Supply actual course/lesson/checklist item IDs from the enrolled published snapshot; automated fixtures are removed after tests.

```ts
import {
  SetChecklistCommandSchema,
  SetChecklistResultSchema,
} from "./src/contracts/checklist-answers.js";

const command = SetChecklistCommandSchema.parse({
  schemaVersion: 1,
  mutationId: crypto.randomUUID(),
  courseId,
  lessonId,
  itemId,
  expectedWorkspaceEpoch: "0",
  expectedRevision: "0",
  checked: false,
});
const response = await client.rpc("set_checklist", { command });
if (response.error) throw new Error("Checklist save unavailable");
const acknowledgement = SetChecklistResultSchema.parse(response.data);
```

Use revision `"0"` only when that item has no saved answer, along with the current workspace epoch. False is a saved value: after first saving false, use revision `"1"` for the next edit. Items have independent revisions, so never replace an entire checklist to change one item. Check `ok` even when HTTP succeeds. Retry uncertain outcomes with the identical command/mutation ID; preserve the intended value and reconcile on `CONFLICT` or `WORKSPACE_CHANGED`.

Read with `client.from("checklist_answers").select("checked, revision::text, updated_at").eq("course_id", courseId).eq("lesson_id", lessonId).eq("item_id", itemId).maybeSingle()`. RLS permits only the active learner's own rows. Cast revisions to text to preserve exact bigint values. A missing row differs from an explicitly saved false value. Replayed acknowledgements may contain an older checked value; refresh current state when reconciling.

## Evidence and checks

Initial tests failed for the missing contract and missing real RPC (`PGRST202` instead of anonymous permission denial). Focused tests cover explicit false, toggling/no-ops, strict boolean/envelope validation, item kind/course/lesson/snapshot binding, concurrent independent items, same-item conflicts, epoch changes, replay and cross-operation/item mismatch, quotas, retained editions/withdrawal, A/B/owner/anonymous privacy, direct-write denial, inactive/unlinked identities, overflow and rate accounting. A completion-preservation scenario exercises check/uncheck at full record/text capacity.

Controlled SQL sessions observe actual lock waits for distinct items, same-item CAS, checklist/evidence record-quota contention and deletion. Earlier text/content concurrency checks remain. Vanilla PostgreSQL exercises the RPC, explicit false, composite constraints, grants and deletion without Supabase. Upgrade checks preserve existing notes, reflections, evidence and quota totals. Fresh migration/type reproducibility and final verification results are recorded in `BUILD_LOG.md`.

Run `npm run verify` for the complete suite. Review is single-agent self-review; human review remains separate. Focused tests invoke Vitest directly with local credentials supplied in memory because the integration wrapper ignores file arguments. Hosted provider/edge checks and the UI remain subsequent work.
