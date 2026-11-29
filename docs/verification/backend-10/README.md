# Backend section 10: resume and navigation

This backend slice remembers the current lesson/section and expanded milestone groups independently of progress, completion and private answers. It exposes authenticated Supabase RPCs; there is no reader UI yet.

## Try the APIs

Use the public project key and an authenticated learner session. Obtain course/version/lesson/section/milestone IDs from a readable published snapshot. Existing learners must use their enrolled version. Keep revisions as decimal strings, and reuse the same command/mutation ID for a transport retry.

```ts
const resumeCommand = {
  schemaVersion: 1,
  mutationId: crypto.randomUUID(),
  courseId,
  versionId,
  expectedWorkspaceEpoch: "0",
  lessonId,
  sectionId: null, // Explicit null clears the previous section.
};
const resume = await supabase.rpc("touch_resume", { command: resumeCommand });

const navigationCommand = {
  schemaVersion: 1,
  mutationId: crypto.randomUUID(),
  courseId,
  versionId,
  expectedWorkspaceEpoch: "0",
  expectedNavigationRevision: "0",
  expandedMilestoneIds: [milestoneId],
};
const navigation = await supabase.rpc("save_navigation", {
  command: navigationCommand,
});
```

Validate responses with `NavigationResultSchema`. Handle both transport errors and typed `ok: false` results. `WORKSPACE_CHANGED` requires a refresh and explicit recovery; `CONFLICT` requires fetching current expanded groups before the user decides what to save. Do not silently retry with updated revisions. `RATE_LIMITED` includes a retry interval. Receipt replays return original metadata and may mark `workspaceChanged` with a current epoch.

The response contains `courseId`, `versionId`, `workspaceEpoch`, `workspaceRevision`, `navigationRevision`, `lastLessonId`, `lastSectionId`, `lastActivityAt` and `expandedMilestoneIds`. Resume uses database time; never send a client timestamp. The future client must coalesce activity to one per 15 seconds plus section changes. Reading enrollment counters through the Data API must cast bigint fields to text:

```ts
const workspace = await supabase
  .from("enrollments")
  .select(
    "course_id,pinned_version_id,workspace_epoch::text,workspace_revision::text,navigation_revision::text,last_lesson_id,last_section_id,last_activity_at,expanded_milestone_ids",
  )
  .eq("course_id", courseId)
  .maybeSingle();
```

Self-only RLS filters these reads. Direct enrollment writes and anonymous RPC calls are denied. Expanded groups preserve their submitted order. An empty initial navigation save creates an enrollment at workspace revision 1/navigation revision 0; subsequent identical saves preserve revisions. Resume does not create a progress record. Navigation does not update activity. Retained expanded groups remain editable after withdrawal; resume requires readable content.

## Verification record

- Test-first failures: missing contract module; real anonymous RPC returned missing-function `PGRST202` instead of permission denial `42501`.
- Focused contract/integration suite: 18 passed (3 unit, 15 real integration), including strict input, explicit null, 50 real milestone IDs, pinned editions, withdrawal, no-op/CAS/epoch/replay behavior, quotas, overflow, rate limits, privacy and completed-progress/text preservation.
- Controlled concurrency passed: resume/navigation field independence, competing navigation CAS, last-committed resume, identical resume retry, and deletion blocking both new APIs, alongside the prior scenarios (30 total learner scenarios).
- Fresh Supabase reset passed after confirming zero application users, Auth users and courses. All 249 assembled migrations applied; generated types matched byte-for-byte before and after reset.
- Full `npm run verify` passed: 8 tooling tests, 214 unit tests, 138 real integration tests (352 combined across 19 files), 238 pgTAP assertions across 10 files, vanilla PostgreSQL 18 fresh/upgrade checks, two content concurrency orderings and 30 controlled learner scenarios. Formatting, lint, type checking and build passed. Integration/coverage took 473.69 seconds.
- Coverage: 98.19% statements, 94.11% branches, 100% functions and 98.65% lines, preserving or improving the prior baseline.
- Single-agent self-review covered the complete diff, authorization, input validation, pinned membership, lock order, receipt replay, epoch/CAS, no-ops, quotas, overflow and migration preservation. No outstanding findings. Only completion documentation changed after full verification; formatting and whitespace checks were repeated. These are local results, not remote CI or human-review approval.

Run `npm run verify` with local Supabase running. It includes native PostgreSQL fresh/upgrade checks, pgTAP, controlled concurrency and real integration coverage. `npm run db:reset` is destructive and requires disposable local data. Generated types must reproduce after reset. Integration suites run serially because they temporarily alter local authentication configuration.

Self-review is separate from independent/human review. Hosted staging, OAuth provider flows, frontend coalescing and multi-device UI checks are not part of these local results.
