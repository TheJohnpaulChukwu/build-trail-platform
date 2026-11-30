# Saved study work in the learner interface

Status: six tasks implemented and verified locally under the owner's authorization, with one commit per task. No push or deployment is authorized by this batch.

## Delivery order

1. Saved checklist answers.
2. Private lesson notes and recoverable drafts.
3. Reflection answers and plain-text evidence.
4. Persisted reading preferences, outline state and resume.
5. Course progress overview and continue-learning link.
6. Integrated study-flow verification and fixes.

Each completed task records its actual evidence in BUILD_LOG.md. Unfinished work is not implied complete by this decision.

## Decisions made during implementation

- Reuse existing database transactions, public-key/caller-token access and portable application identities. No schema change is needed for the checklist interface. Applied migrations and production data remain untouched.
- Browser features use private HTTP endpoints; provider RPC calls stay inside the backend adapter. New checklist routes are GET `/api/v1/lessons/checklists` and POST `/api/v1/lessons/checklist`.
- Each authored checklist item saves independently with its stable ID, workspace epoch and decimal-string revision. The UI displays acknowledged values and retries the identical command after uncertain failures. Conflicts require explicit reload and a new user choice.
- Checklist completion never changes lesson completion or review status. A different enrolled edition disables these controls rather than silently writing against another edition.
- Read snapshots are fenced by workspace reads before and after the RLS-protected records. A concurrent change produces an unavailable response, never a falsely authoritative snapshot. Reads reject duplicate IDs and excess records rather than silently truncating them.
- The current UI foundation is retained. Design polish and wider operational release work are outside this batch.

## Verification boundaries

Local integration uses disposable synthetic accounts and the existing local Supabase stack. No real provider login, production smoke test or deployment is part of these commits. Browser checks distinguish guest journeys from authenticated component/API verification. The existing hosted recovery and broader accessibility gates remain open.

## Task 2: private notes and local recovery

- Preserve decision 0007's large-text boundary: note writes use the existing `save_note` RPC with the public key and the verified user's bearer, behind an exact allowlist in the session request adapter. Note reads use GET `/api/v1/lessons/notes`. The metadata API's 4 KiB limit remains unchanged. This refines the checklist-specific HTTP choice above; no new hosted endpoint/body-limit assumption is introduced.
- One coordinator owns each account/environment/course/lesson note across editor mounts. It keeps submitted commands separate from newer typing, debounces 800 ms with a five-second typing ceiling, retries transient failures at bounded backoff intervals with the same command, and stops on conflicts or terminal errors. A fresh read after acknowledgement prevents historical receipts from replacing a newer server copy.
- IndexedDB stores only scoped pending drafts and frozen commands, never credentials or the private query cache. Storage errors retain the in-memory text and expose download recovery. Malformed drafts remain quarantined rather than being silently overwritten. Local storage is disclosed as unencrypted.
- Explicit sign-out checks pending drafts and offers return/save, download, or explicit discard. Expiry/account changes stop old coordinators but retain same-user recovery drafts. Clearing drafts waits for pending storage writes so an old asynchronous write cannot recreate a discarded draft.
- Notes are plain text, limited by the existing 50,000-code-point/200,000-byte contract. Empty saves clear text without deleting its revision history. No automatic last-writer-wins resolution or completion gate is added.

## Task 3: reflections and evidence

- Reuse the text coordinator for notes, each stable reflection prompt and the independent lesson evidence field. Draft keys include field kind and, for reflections, item ID. Existing version-1 note keys remain readable; adding supported fields requires no IndexedDB store migration.
- Reflection reads require one item ID and return one answer, rather than collecting potentially large private text for every prompt. Evidence reads return one lesson record. Both use the same before/after workspace fence and caller-only RLS. Writes retain the approved `save_reflection`/`save_evidence` RPCs and exact text limits.
- Evidence is private plain text, not an attachment upload, executable code, automatic grading or a completion prerequisite. Reflection labels come from the imported lesson items. Each field has independent revision, draft, retry and conflict state.
- The privacy page describes these newly exposed study records. The working design foundation stays unchanged; these are functional study controls, not a new theme.

## Task 4: reading settings, outline and resume

- Reading size, font, theme and focus use the existing account preferences revision. Selections preview immediately; an explicit save distinguishes a local choice from an acknowledged account save. Conflicts require reload and a new choice. Guests retain the existing device theme and session-only reading controls.
- Outline expansion uses stable milestone IDs and an explicit save. The base navigation revision is captured when editing begins, so background refresh cannot silently turn a stale selection into an overwrite. Preview editions cannot save outline changes.
- Entering a lesson passes its selected section to `start_lesson`. Subsequent authored section-link changes use `touch_resume`, serializing saves and retaining the original command for retries. No scroll tracking or periodic activity polling is added.
- Workspace reads expose the existing caller-only `read_workspace` snapshot through GET `/api/v1/lessons/workspace`; small settings/navigation writes reuse the approved RPCs through the exact session allowlist. No database schema or production configuration changes.

## Task 5: course progress overview

- Summaries count required stable lesson IDs in the learner's enrolled edition; optional lessons and retired IDs cannot inflate the percentage. Earlier-edition completion remains completion for the same stable lesson. An edition with no required lessons shows a count without a percentage.
- GET `/api/v1/lessons/summary?courseId=<uuid>` returns `{ workspace, progress }`. The private summary endpoint reads only records belonging to the enrolled edition's bounded lesson-ID set, then fences the response against workspace changes. It uses caller RLS and decimal revision strings, never an administrative key or one request per lesson.
- Continue prefers the saved lesson and maps its stable section ID to the authored anchor. Without a valid saved lesson it selects an in-progress lesson, then an incomplete lesson, then the first lesson. Section-read failure is explicit and falls back to the lesson start. Review flags remain independent of completion.

## Task 6: integrated verification and navigation fix

- Saved focus applies to lesson reading only. Course overviews and references retain their navigation, and lessons expose an explicit exit-focus control. Leaving focus is a preference edit with the same visible save behavior as other reading settings.
- Keep the existing design foundation and imported content intact. This pass verifies functional study behavior; it does not introduce another theme, content rewrite or operational release.
- Final local evidence and reproducible checks are in [saved study work verification](../verification/saved-study-work/README.md). Hosted recovery, broad accessibility/download checks and provider branding remain separate release work.
