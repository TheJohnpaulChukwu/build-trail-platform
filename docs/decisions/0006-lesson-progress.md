# Lesson status and review edits

Status: implementation clarification for roadmap section 4, following the frozen data/API contracts and decisions 0002, 0004 and 0005.

Learners can set a lesson to `not_started`, `in_progress` or `completed`, and independently set its review flag. Both commands compare the whole progress revision, so competing status and review edits cannot overwrite one another silently. An epoch mismatch takes precedence over a record conflict. Missing progress expects revision `0`; its first persisted value has revision `1`, including an explicit false review flag.

Completing a lesson stores database time and the learner's pinned edition. Reversing completion clears both completion fields. Status edits preserve the review flag; review edits preserve status and completion. Repeating an unchanged value with the current revision succeeds without changing progress time, record revision or workspace revision. Repeating completion does not replace its original date. Stale revisions conflict even if the requested value matches current state.

These operations can create an enrollment and progress together for a readable lesson, using the current published edition for a new enrollment. Review commands have no version argument: the existing pin, or current edition for a new enrollment, determines the snapshot. Status commands must name that same edition. Existing pins never change. Unlike Start lesson, these edits leave resume position, activity, expanded milestones and navigation revision unchanged. A first status/review save may consequently return a null `lastLessonId`.

Existing retained progress remains editable after withdrawal: learners can change its review flag or set a non-completed status. Creating a record or requesting completed status requires a readable published lesson in the pinned edition. Withdrawal never grants access to someone else's work. Archived-work reads/UI and edition switching remain later sections.

## Transport and transaction

- `POST /api/v1/lessons/status` maps to `public.set_lesson_status(command jsonb)`.
- `POST /api/v1/lessons/review` maps to `public.set_review_flag(command jsonb)`.
- Both use strict schemas in `shared/contracts/lesson-progress.ts`, the existing 4 KiB JSON limit, verified caller token, public project key, matching `Idempotency-Key`, timeout budget and no-store responses. `CONFLICT` maps to HTTP 409; the client must refresh and explicitly reconcile its intended edit.
- A private shared progress transaction keeps authorization, epoch/CAS, quotas, rate limits and receipt behavior consistent between the two RPCs. Its operation selector cannot be invoked directly by browser roles. Core SQL remains provider independent; Supabase-specific grants are separate migrations.
- The existing profile/quota locking protocol serializes writes with starts and account deletion. Course visibility is held stable during content checks. New enrollment insertion is protected by the account lock and followed by an enrollment row lock.
- Successful edits and no-ops create seven-day receipts in the same namespace as starts. Replays preserve the original acknowledgement, carry a fresh request ID and flag epoch changes. Expected failures commit request/study attempt accounting without modifying learner records or saving a success receipt. Replays consume only the separate request budget.
- Quotas count actual inserts; edits do not add usage. Revision overflow rejects changes atomically while permitting no-ops. Receipt cleanup and deployment limits remain as documented in decision 0005.

No frozen specification was changed. Notes, reflections, evidence, checklists, explicit navigation/resume saves, UI and staging remain subsequent work.
