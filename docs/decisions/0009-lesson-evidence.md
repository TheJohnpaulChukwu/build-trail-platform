# Private lesson evidence

Status: implementation of the next learner-save slice, following the frozen data/API specification and decisions 0002 and 0004–0008.

Learners save plain-text self-report through `public.save_evidence(command jsonb)`. The exact command and acknowledgement shapes are the same as notes, so TypeScript exports evidence-named aliases of the existing strict schemas/types and SQL directly reuses `private.valid_save_note_command`. There is no extra field for attachments, grading or execution. Text that resembles a URL or script remains stored text.

`public.lesson_evidence` is keyed by application user/course/lesson. Its enrollment FK cascades on application-account deletion; its stable lesson FK restricts content deletion and is indexed. Self-only active-account RLS protects reads, with no application-owner bypass or browser table writes. Unlinking a provider identity retains the application-owned record but removes access through that identity.

A first save to a readable published lesson creates enrollment and evidence atomically. Existing enrollments retain their edition. New evidence requires the readable pinned snapshot; existing evidence remains editable after withdrawal. Evidence has independent CAS from notes, reflections and progress. Saves never change completion, review flags, navigation/activity or another text record, and evidence is not a completion requirement.

Epoch is checked before record revision. Missing evidence expects revision zero; first insertion, including empty text, starts at one. Clearing stores an empty string and advances revision while releasing bytes but retaining the record slot. No-op saves preserve record/workspace revisions and timestamps. A changed record advances workspace revision once. Revisions are decimal strings at the wire boundary and overflow fails safely.

Exact whitespace, Unicode normalization and line endings are preserved. Bodies share the note limits of 50,000 code points and 200,000 UTF-8 bytes, within 10 MiB aggregate account text. The shared quota lock serializes note/reflection/evidence byte deltas and actual inserted-record counts. Underflow fails closed. Enrollment/record limits and request/study budgets remain unchanged.

Seven-day receipts bind the operation and exact command, and store acknowledgement metadata without private bodies. Cross-operation mutation-ID reuse is rejected; identical retries acknowledge the original result with a fresh request ID and indicate later workspace epoch changes. Account access is rechecked even on replay. The explicit transaction follows the existing note implementation; no dynamic-table mutation framework or changes to applied migrations are needed.

Evidence travels through authenticated Supabase RPC using the public project key and learner session. No HTTP metadata route or body-cap increase is introduced. Direct reads cast bigint revisions to text. PostgreSQL rejects NUL/unpaired-surrogate JSON before function entry; the client schema rejects those inputs first. Local maximum-body tests cover actual Data API transport; hosted gateway allowance and edge controls remain staging checks.

Twelve forward migrations separate nine ordinary PostgreSQL statements from three Supabase grants/revocations. Checklists, explicit navigation/resume saves, frontend editors and hosted deployment remain later work.
