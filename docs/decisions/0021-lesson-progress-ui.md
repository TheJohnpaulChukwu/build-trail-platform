# 0021 — Lesson start and progress controls

Status: implemented bounded slice of roadmap step 10.

## Learner behavior

A signed-in learner opening a readable lesson loads their saved workspace and progress, then starts that lesson through the existing API. The start intent keeps one mutation ID across effect restarts and retries. The transaction creates enrollment/progress where needed and preserves an existing completion. Guests see a sign-in link preserving their lesson, edition and section; public reading remains available.

The lesson offers explicit **Mark complete**, **Reopen lesson** and an independent **Needs review** flag. Completion shows its date and whether it belongs to the displayed edition. These controls do not depend on checklists, reflections or evidence. Only acknowledged values are displayed; pending writes disable overlapping edits.

A different workspace pin disables saving and offers the saved edition. This never silently repins enrollment. A new learner viewing a retained edition likewise must open the current edition before their first start. Lesson start still records lesson-level resume activity; section tracking and a dedicated resume experience are later work.

## Private read contract

`GET /api/v1/lessons/progress?courseId=<uuid>&lessonId=<uuid>` returns `{ workspace, progress }`; `progress` is null only after a successful self-only read finds no record. The strict schemas live in `shared/contracts/progress-read.ts`. Unknown/duplicate query parameters, including caller-supplied account IDs, are rejected. Responses use `no-store` and the existing request deadline/logging rules.

The backend verifies the caller token, reads the existing `read_workspace` RPC, selects the caller's RLS-filtered progress row, then rechecks workspace epoch/revision/pin. A concurrent change causes a retryable unavailable result instead of combining incompatible snapshots. This adds three bounded Data API reads after Auth verification; it avoids a new SQL function/migration. Bigint progress revisions are cast to text in PostgreSQL before JSON decoding. No administrative credentials or changes to grants, RLS or schemas.

Existing write endpoints and their epoch/CAS, quota and receipt semantics remain unchanged. Successful writes trigger a fresh private read because an idempotent receipt may acknowledge an earlier state. Course/lesson/mutation identities in responses are checked before accepting them.

## Request and recovery lifecycle

Private query keys include the verified application user, API environment, course and lesson. The Auth provider supplies an account-bound request function without exposing bearer strings to controls. Session changes/sign-out abort private requests; a late response cannot install another session's result. HTTP 401/403 clears verified access and private cache. Queries revalidate on focus and new lesson entry.

Network/ambiguous failures retain the frozen command in memory; Retry reuses its exact body, mutation ID and expected revision. Rate-limited retries stay disabled until the returned wait expires. Conflicts and workspace changes do not retry automatically: reload current saved progress, then choose a new explicit action. Storage limits, authorization and content withdrawal display distinct failures.

This slice has no unsaved text drafts. Pending boolean/status intents are not persisted across navigation, reload or sign-out; returning reads authoritative database state, since an aborted request may already have committed. It does not claim offline saves. Text editors must add durable scoped drafts and explicit sign-out recovery before shipping.

## Validation and remaining scope

Frontend tests cover start/completion/reopening, review independence, uncertain-save retries, conflicts, edition mismatch, failed reads, response identity validation and account-change cancellation. Real local HTTP/Auth/Data API tests exercise the browser transport helpers, completion and fresh reads, separate-account isolation, inactive-account denial and a revision above JavaScript's safe integer limit. Provider failure/race tests cover mixed snapshots and malformed responses.

Real OAuth browser acceptance remains blocked by provider configuration, as documented in decision 0020. Authenticated controls are component-tested and their transport is exercised against real local services; browser checks cover guest navigation. Course-wide progress summaries, reset-to-not-started controls, checklist/notes/reflections/evidence editors, persisted preferences, section resume and archived work are separate slices. No deployment or paid service is introduced.
