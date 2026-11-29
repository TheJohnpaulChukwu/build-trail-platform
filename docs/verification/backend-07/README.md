# Reflection answers: verification and local use

This is the private reflection-save backend, with no editor UI yet. [Decision 0008](../../decisions/0008-lesson-reflections.md) records item identity, edition, privacy and transaction rules.

## Try it locally

Start local Supabase with `npm run db:start` and apply pending migrations with `node scripts/supabase.mjs migration up --local`. Use an authenticated client with the public project key and learner session. Supply actual course, lesson and reflection item IDs from the enrolled published snapshot; automated fixtures are removed after tests.

```ts
import {
  SaveReflectionCommandSchema,
  SaveReflectionResultSchema,
} from "./src/contracts/lesson-reflections.js";

const command = SaveReflectionCommandSchema.parse({
  schemaVersion: 1,
  mutationId: crypto.randomUUID(),
  courseId,
  lessonId,
  itemId,
  expectedWorkspaceEpoch: "0",
  expectedRevision: "0",
  body: "My reflection on this prompt.",
});
const response = await client.rpc("save_reflection", { command });
if (response.error) throw new Error("Reflection save unavailable");
const acknowledgement = SaveReflectionResultSchema.parse(response.data);
```

Use revision `"0"` only for an absent answer and the current workspace epoch. Later edits use the answer's latest acknowledged revision. Each prompt's revision is independent of notes, progress and other prompts. Retry uncertain saves with the identical command and mutation ID; preserve the draft and reconcile on `CONFLICT` or `WORKSPACE_CHANGED`.

Read with `client.from("reflection_answers").select("body, revision::text, updated_at").eq("course_id", courseId).eq("lesson_id", lessonId).eq("item_id", itemId).maybeSingle()`. RLS permits only the active learner's own rows. Casting revision to text preserves exact bigint values. Send an empty body to clear while retaining the record. Check `ok` even when HTTP succeeds; acknowledgements contain metadata only.

## Evidence and checks

Initial unit tests failed because the contract was missing; the real anonymous RPC test returned missing-function `PGRST202` instead of permission denial. Focused tests cover exact and maximum escaped text, strict envelopes, wrong-kind/missing/cross-lesson item IDs, independent answers, edition pins, removed prompts, withdrawal, A/B/owner/anonymous access, direct-write denial, inactive/unlinked identities, epoch/revision/retry rules, quotas, overflow and rate accounting.

Controlled database sessions observe lock waits for competing note/reflection byte usage, same-prompt revision edits and deletion. Vanilla PostgreSQL executes the RPC without a provider schema and checks constraints, grants, accounting and deletion. The existing fresh/upgrade harness and full verification remain required. Results and reproducible generated-type evidence are recorded in `BUILD_LOG.md`; review is single-agent self-review.

Hosted gateway configuration, OAuth and abuse controls remain staging work. The integration runner still ignores file arguments; focused runs invoke Vitest directly with local credentials supplied in memory. Run `npm run verify` for the complete required suite.
