# Course foundation verification

Date: 2026-11-28 (America/Edmonton). Branch: `feature/course-data-foundation`, based on merged foundation `75fdb76`.

## Scope

Strict bounded manifests with synthetic one-lesson/two-lesson bundles; course identities, versioned metadata and content rows; composite relational integrity; public/owner read policies; accepted-snapshot immutability and route privacy. See decision 0003. This is not full content adaptation, archive validation, an AST parser, a publishing workflow, learner mutations or deployment.

## Tests-first and review evidence

- Manifest tests first failed because the implementation module did not exist. Initial contract implementation then passed 62 cases.
- Database tests first failed because course/version tables did not exist. Real Data API fixture setup likewise failed on the missing `courses` table, while the existing 14 identity integration tests passed.
- Review identified that a draft rename of an already-published lesson could expose its route. The added database regression failed with three visible routes instead of two; the other 141 assertions passed. Three additional migrations introduced an exact-slug visibility helper and policy. Retained published historical URLs remain readable.
- Review identified row-order-dependent history checks: a matching duplicate could hide an earlier conflicting UUID mapping. Three tests failed before changing the validator to inspect every historical row. All 65 manifest tests then passed, with 100% scoped statement/branch/function/line coverage.
- Reviewed and aligned SQL and manifest version-label, prerequisite and metadata constraints. Added malformed metadata, cross-course references, immutable ready rows, invalid-state transitions and unsafe pre-existing reader-role regression checks.
- The concurrency harness was independently reviewed and observed real PostgreSQL blocking relationships, not inferred ordering from arbitrary sleeps. Both writer-before-freeze and freeze-before-writer cases passed; the rejected late write left the frozen data unchanged.
- A fixture `.inc` file was incorrectly reformatted as prose by Prettier during development. It was repaired and explicitly excluded; real SQL tests subsequently passed.
- Final independent review found no remaining must-fix issues. Each agent-owned implementation was reviewed by another agent or root; the concurrency script was reviewed independently of its author.

## Executed results

| Check                           | Result                                                                                                                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Merged-foundation GitHub run    | Passed: https://github.com/TheJohnpaulChukwu/build-trail-platform/actions/runs/46213501796                                                                                            |
| Migration assembly              | 142 total single-statement migrations match canonical sources; 88 added in this section (83 core, 5 Supabase)                                                                         |
| Upgrade                         | Initial 85 course statements applied to the existing local Supabase identity schema; the final three route-policy statements were verified by fresh replay and vanilla upgrade checks |
| Fresh replay                    | `npm run db:reset` passed with all 142 migrations and issuer configuration                                                                                                            |
| Vanilla PostgreSQL 18           | Fresh/replay databases passed; pre-upgrade application preferences and quotas retained; unsafe reader-role attributes/membership rejected                                             |
| pgTAP                           | 142 assertions passed: 80 content and 62 existing identity assertions                                                                                                                 |
| Concurrency                     | Both real parent-lock orderings passed; late snapshot edit rejected with SQLSTATE 23514                                                                                               |
| Unit and real integration       | Final combined run: 125 tests passed (65 manifest, 40 backend unit, 6 content integration, 14 identity integration)                                                                   |
| Tooling                         | 8 passed                                                                                                                                                                              |
| Combined coverage               | 98.06% statements, 94.23% branches, 100% functions, 98.37% lines; per-file gates passed                                                                                               |
| Generated database types        | Regeneration after reset matched byte-for-byte                                                                                                                                        |
| Full verification               | `npm run verify` exited 0; formatting, lint, strict types and compilation passed                                                                                                      |
| New branch remote CI/deployment | Not run; this section is committed locally only                                                                                                                                       |

The final combined coverage run includes the three history regressions added after the initial unit step (102 tests before those additions, 105 unit tests after). Targeted formatting/lint and final static checks were repeated after that change.

## Test isolation and limits

Integration files run serially because issuer configuration and owner assignment are singleton state. All database suites target real local services. Anonymous/member/owner Data API assertions require SQLSTATE 42501 for denied writes, rather than accepting arbitrary validation failures as authorization evidence.

Trusted local fixture cleanup temporarily bypasses immutability triggers only for exact reserved/generated fixture IDs; ordinary application and browser code cannot perform that cleanup. Fixtures are synthetic, not learner content. Schema/type generation and plain PostgreSQL checks do not establish hosted migration permissions, production OAuth, Storage behavior or deployment acceptance.

The source `CLAUDE.md` and original course files were not modified. Local untracked `.idea/` files remain outside the commit.
