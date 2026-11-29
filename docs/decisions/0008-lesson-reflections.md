# Private reflection answers

Status: implementation of the next learner-save slice, following the frozen data/API specification and decisions 0002 and 0004–0007.

Learners save exact text through `public.save_reflection(command jsonb)`. It extends the note command with `itemId`; the acknowledgement includes that item ID and revision metadata but no body. Identity comes from the authenticated mapping, and edition comes from the enrollment. The TypeScript contract reuses the note text/envelope rules; SQL validates the item ID and delegates the remaining envelope to the existing strict note validator.

`public.reflection_answers` is keyed by application user/course/lesson/item. The enrollment FK cascades on account deletion. A fixed `reflection` kind and composite stable-item FK prevent attaching an answer to a section, checklist, different lesson or course. The item FK is indexed. Self-only active-account RLS protects reads; direct browser writes and owner access to another learner's answers remain denied.

Creating an answer requires the reflection item in the readable pinned published lesson snapshot. An absent enrollment pins the current published edition and is inserted atomically with the first answer. A stable item present only in another edition is insufficient. Existing answers remain editable after withdrawal; retained enrollment pins continue to make removed prompts available in their original edition. Saving answers never changes lesson completion, review flags or navigation/activity and never gates completion.

Each prompt has independent CAS. Epoch is checked before its revision; changes to another answer do not conflict. Empty answers are stored, and clearing advances revision while releasing bytes but retaining the record slot. No-ops retain timestamps and answer/workspace counters. Changed answers advance workspace revision exactly once. These semantics, seven-day receipts, bounded cleanup, profile/quota lock order, request/study budgets, safe overflow and underflow handling match notes.

Exact whitespace, Unicode normalization and line endings are preserved. The shared limits remain 50,000 code points and 200,000 UTF-8 bytes per body, and 10 MiB aggregate text per account. Notes and reflections serialize against the same quota row and charge actual UTF-8 byte deltas. Receipt hashes bind operation, prompt and exact text; stored acknowledgements never duplicate text. Cross-operation or cross-prompt mutation-ID reuse is rejected.

The RPC uses the learner session and public project key. Reads cast bigint revision to text. No new HTTP metadata route or larger metadata body allowance is introduced. Local Data API maximum-body tests cover reflections; hosted body allowances and edge abuse controls remain staging checks. NUL/unpaired-surrogate JSON fails before SQL function entry, with client validation catching it first.

The new RPC is deliberately explicit, following the existing note transaction with item-specific storage and permission checks. A generic dynamic-table write framework would obscure grants, foreign keys and locking. Existing applied migrations are unchanged; fourteen forward migrations keep core PostgreSQL separate from Supabase grants. Evidence, checklists, explicit navigation/resume saves and frontend editors remain later slices.
