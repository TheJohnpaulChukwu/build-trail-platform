# Lesson notes: verification and local use

This is the private note-save backend, with no editor UI yet. [Decision 0007](../../decisions/0007-lesson-notes.md) defines text limits, clearing, quota accounting and transport behavior.

## Try it locally

Start local Supabase with `npm run db:start`, then apply pending migrations using `node scripts/supabase.mjs migration up --local`. Use an authenticated Supabase client configured with the public project key and the learner's session. Substitute actual published course/lesson IDs; automated fixtures are removed after tests.

```ts
import {
  SaveNoteCommandSchema,
  SaveNoteResultSchema,
} from "./src/contracts/lesson-notes.js";

const command = SaveNoteCommandSchema.parse({
  schemaVersion: 1,
  mutationId: crypto.randomUUID(),
  courseId,
  lessonId,
  expectedWorkspaceEpoch: "0",
  expectedRevision: "0",
  body: "My first lesson note.",
});
const response = await client.rpc("save_note", { command });
if (response.error) throw new Error("Note save unavailable");
const acknowledgement = SaveNoteResultSchema.parse(response.data);
```

Use epoch/revision `"0"` only for absent work; subsequent edits use the latest acknowledged note revision and current workspace epoch. Note and progress revisions are independent. Keep the same command and mutation ID when retrying an uncertain result. On `CONFLICT` or `WORKSPACE_CHANGED`, preserve the draft and refresh/reconcile rather than blindly retrying against newer revisions.

Read the caller's saved note with `client.from("lesson_notes").select("body, revision::text, updated_at").eq("course_id", courseId).eq("lesson_id", lessonId).maybeSingle()`. Cast the revision to text when reading so PostgreSQL bigint values remain exact decimal strings in JavaScript. Reads are protected by RLS. The owner cannot inspect someone else's note. Send `body: ""` to clear a note; this retains the record and its revision history.

The mutation response contains metadata, never note text. Check `ok` even when Data API HTTP transport succeeds. Raw NUL/unpaired-surrogate JSON fails at the PostgreSQL JSON boundary before the RPC can return its typed envelope. The executable client schema catches these inputs first.

## Evidence and checks

The initial unit test failed for the missing contract, and the real RPC test returned missing-function `PGRST202` instead of anonymous permission denial. Development tests exercise exact Unicode/control-character round-trips and maximum encoded payloads, schema rejection, private A/B/owner/anonymous access, direct-write denial, retained editions/withdrawal, empty/no-op saves, epoch/CAS/replay, byte/record/enrollment quotas, overflow and rate accounting.

Controlled SQL sessions observe actual lock waits for competing notes at the aggregate quota, same-note CAS and account deletion; existing learner/content concurrency checks remain. Vanilla PostgreSQL tests execute the RPC without Supabase, verify constraints, clear accounting, denied grants and application deletion. The existing upgrade harness preserves completed progress, enrollment, content and quotas while applying these new migrations.

Final test counts, fresh replay/type reproducibility and coverage results are recorded once in `BUILD_LOG.md`. Review is single-agent self-review. The integration runner still ignores file arguments; focused development runs invoke Vitest directly with local credentials passed in memory. Use `npm run verify` for all required checks.
