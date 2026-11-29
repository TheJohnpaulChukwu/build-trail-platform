# Backend section 11: account settings

This slice saves reading preferences and an optional profile name through authenticated Supabase RPCs. It does not change course work or provide a settings UI.

## Try it

Use the public project key with the learner session. The existing account context returns preference defaults and revision `"0"` when no row exists. Preserve revisions as strings. Retry transport failures using the exact same command and mutation ID.

```ts
const preferenceCommand = {
  schemaVersion: 1,
  mutationId: crypto.randomUUID(),
  expectedRevision: "0",
  patch: { theme: "dark", readingSize: "large", focus: true },
};
const preferences = await supabase.rpc("save_preferences", {
  command: preferenceCommand,
});

const nameCommand = {
  schemaVersion: 1,
  mutationId: crypto.randomUUID(),
  displayName: "Synthetic learner", // null clears; empty text is also valid.
};
const name = await supabase.rpc("save_profile_name", { command: nameCommand });
const current = await supabase.rpc("account_context");
```

Validate acknowledgements using `SavePreferencesResultSchema` and `SaveProfileNameResultSchema`, and handle both transport errors and typed `ok: false` results. The preference response returns theme, reading size/font, focus, revision and `updatedAt`. The name response returns only `updatedAt`, keeping personal text out of the receipt. Fetch account context for the current name; replayed acknowledgements describe the original save, not necessarily the latest value.

On `CONFLICT`, refresh preferences and let the user decide how to apply their changes. Do not automatically resubmit against a fresh revision. A first explicit default save creates revision one; later identical patches preserve timestamps/revision. Name changes have last-committed semantics. Rate limits include a retry interval. Both calls remain available at text/study/enrollment capacity and never change quota totals or course workspace counters.

Direct table writes and anonymous RPC calls are denied. Self reads are supported through `account_context` or the existing RLS-protected profile/preferences tables. Cast preference revisions with `revision::text` for direct Data API reads. No response or request accepts role, owner, provider, account-state or user-ID authority fields.

## Verification

- Initial expected failures: absent TypeScript module and missing real RPCs (`PGRST202` rather than permission-denied `42501`).
- Initial focused suite passed 16 tests; the expanded suite passed 18 (4 unit, 14 real integration), including invalid Unicode and expired receipts.
- Type checking initially caught an assertion that accessed success data without narrowing the response union. Corrected the assertion; type checking and lint passed.
- Controlled learner concurrency passed with eight new scenarios: preference creation CAS, preference retry, name retry, last-committed name, both preference/name lock orderings and two account-deletion blocks (38 total learner scenarios).
- Fresh Supabase reset passed after confirming zero application users, Auth users and courses. All 258 assembled migrations applied, and generated types matched byte-for-byte before and after reset.
- Full `npm run verify` passed: 8 tooling tests, 218 unit tests, 152 real integration tests (370 combined across 21 files), 251 pgTAP assertions across 11 files, vanilla PostgreSQL 18 fresh/upgrade checks, both content concurrency orderings, all 38 learner concurrency scenarios, formatting, lint, type checking and build.
- Coverage: 98.24% statements, 94.19% branches, 100% functions and 98.69% lines, preserving or improving the baseline. Integration/coverage took 514.50 seconds.
- Single-agent self-review of validation, profile/quota lock order, CAS/no-op behavior, privacy, receipts, migration preservation and the complete diff found no outstanding issues. Only completion documentation changed after full verification; formatting and whitespace checks were repeated. These are local results, not remote CI or independent/human approval.

Run `npm run verify` with local Supabase available. Database suites run serially; a reset is destructive and requires disposable local data. Self-review and local checks do not replace remote CI, independent/human review, hosted OAuth verification or frontend checks.
