# Enrollment foundation verification

Branch: `feature/enrollment-foundation`, based on merged course foundation `be0ae01`. See [decision 0004](../../decisions/0004-enrollment-version-pinning.md).

## Scope

One enrollment per application user/course with a permanent same-course published-edition pin, bounded resume/navigation state, nondecreasing workspace/navigation counters, account-deletion cascade and active-user self-only reads. Twelve new single-statement migrations keep PostgreSQL core separate from Supabase role wiring.

This section does not add a learner-facing enrollment/save mutation endpoint, quota accounting, an edition-switch workflow or UI. Trusted fixture inserts are test setup, not a supported application flow. Generated raw database types describe bigint fields as numbers; future API adapters must expose exact decimal strings before these counters are consumed by learner-save clients.

## Tests first and review

- The independent tester wrote the core assertions before implementation. `npm run test:core-db` exited 1 at `enrollment schema required`, establishing the intended missing behavior with the existing database dependencies running.
- A separate coder implemented canonical migrations. A separate reviewer checked the schema, policies, guards, tests, upgrade harness and scope documents. Root coordinates shared database execution and integration.
- Review requested an independent 50-valid/51-valid milestone boundary case so a duplicate-ID error cannot accidentally stand in for the cardinality limit.
- The vanilla PostgreSQL harness now installs the merged course migrations, stores real synthetic course/version/lesson snapshots, applies the new migrations and compares the prior snapshots unchanged. Existing preference/quota preservation checks remain.

## Verification results

| Check                    | Executed result                                                                                                                                                                           |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Migration assembly       | 154 total single-statement migrations verified; 12 new (nine core, three Supabase).                                                                                                       |
| Local upgrade            | All 12 new statements applied to the existing Supabase course schema.                                                                                                                     |
| Fresh Supabase replay    | `npm run db:reset` passed after confirming the local database contained no application users or courses.                                                                                  |
| Vanilla PostgreSQL 18    | Fresh/replay migrations, enrollment invariants and existing course/identity data preservation passed. The 50-valid/51-valid milestone cases passed.                                       |
| Supabase pgTAP           | 160 assertions passed: 18 enrollment, 80 content and 62 identity.                                                                                                                         |
| Real Data API            | 25 integration tests passed, including five enrollment scenarios; calls use real local Auth and Data API.                                                                                 |
| Unit and tooling         | 105 unit tests and eight tooling tests passed.                                                                                                                                            |
| Concurrency regression   | Both existing edit/freeze parent-lock orderings passed. This slice adds no learner mutation concurrency workflow.                                                                         |
| Coverage                 | 98.06% statements, 94.23% branches, 100% functions and 98.37% lines; per-file gates passed. SQL behavior is covered separately by database tests.                                         |
| Generated types          | Regenerated after fresh replay and matched byte-for-byte against the upgraded schema's types.                                                                                             |
| Full gate                | `npm run verify` exited 0, including format, lint, typecheck and build. Documentation formatting/link checks repeated after final result updates.                                         |
| Independent review       | Read-only reviewer reported no actionable findings after the tester strengthened the milestone limit case. Root reviewed the complete change.                                             |
| Agent setup              | TOML parsed and required fields checked. Roles/model choices were exercised through explicit delegation in this session; automatic loading in a new app session is not claimed as tested. |
| Remote CI and deployment | Not run for this branch; local commits only.                                                                                                                                              |

## Verification commands

With the local Supabase stack running, `npm run verify` checks assembly, tooling, formatting, lint, types, unit behavior, plain PostgreSQL migrations/constraints, Supabase SQL assertions, content concurrency, real API integration/coverage and compilation. `npm run test:integration` includes the enrollment Data API scenarios.

These tests use synthetic users and courses. Integration suites run serially; only the coordinator operates shared database migrations, resets and tests. Plain PostgreSQL uses a separate disposable container. Local logs under `.local/enrollment-*.log` are ignored and are not release artifacts.

## Review and deployment boundaries

Automated coder/tester/reviewer checks do not represent required human approval. No human review or deployment is claimed. Existing course migrations and frozen specification snapshots are unchanged. New migration rollback is not automatic: there is no production deployment in this section, and future deployed changes must use reviewed forward migrations.
