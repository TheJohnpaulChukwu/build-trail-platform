# Enrollment and retained course editions

Status: the user confirmed that existing learners should keep their older course edition after publication of an update. This refines the frozen baseline's page-level version pinning into a durable enrollment pin. Earlier identity and course decisions still apply.

## Learner behavior

An enrollment connects one BuildTrail application user to one course and one published course version. Changing the course's active version does not change existing enrollments. Future first-enrollment operations will select the active published version inside their transaction; repeat visits use the saved pin.

For example, learner A enrolls in edition 1.0.0. The owner publishes 1.1.0. Learner A remains on 1.0.0; a new learner can begin 1.1.0. A version-switch workflow is not included or implicitly authorized by this decision. The current pin cannot be changed in place.

Course withdrawal still removes ordinary learner access to content, including pinned content. A pin is not an access-control bypass. The learner can retain and read their own enrollment even when its course is withdrawn. Any future progress denominator must use the enrolled edition rather than silently switching to the latest outline.

## Bounded database section

This section adds enrollment storage and self-only reads, not a public enrollment mutation API. Enrollment creation by real learners will arrive with the start/save RPC work, including authoritative quota accounting, idempotency, rate limits and lock order. Trusted test inserts are fixtures, not a supported learner creation path.

The enrollment primary key is `(user_id, course_id)`, where user ID references `private.app_users`. `pinned_version_id` must reference a published version of that same course. Trusted creation may reference a retained published version for eventual restoration/import support; the future first-enrollment RPC must choose the active readable version. Initial enrollment insertion does not make drafts or withdrawn courses publicly readable.

The row also holds the workspace epoch, workspace revision, navigation revision, optional last lesson/section/activity and expanded milestone IDs required by the learner-save specification. Counters start at zero and cannot decrease. Resume references must belong to the pinned snapshot; a section must be a section in the selected lesson. Expanded milestone IDs must be distinct, non-null IDs from that snapshot, in a one-dimensional array of at most 50 entries. The serialized stored row is bounded to 4 KiB.

User, course and pinned edition cannot be reassigned. The enrollment survives ordinary deletion attempts and future import/replace operations; deleting its application account cascades its removal. Later explicit version-switch requirements would need a reviewed forward migration and workspace-conflict rules.

Only the mapped, active learner can read their own enrollment. The platform owner has no special right to read other learners' enrollment rows. Anonymous callers and direct browser writes are denied. Existing provider-neutral roles/resolver and separate Supabase grants remain the boundary.

## Acceptance evidence

Verify same-course published pins, reference constraints, monotonic counters, array/size bounds, retained pins after publication changes, withdrawal without enrollment loss, A/B/owner isolation, inactive/unlinked denial and account-deletion cascade. Apply fresh and upgrade migrations and check existing data preservation. Actual results belong in the section verification record; this decision does not itself claim tests passed.
