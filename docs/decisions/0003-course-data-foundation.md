# Course contracts and database foundation

This section implements the content-contract and course-data portions of D02/D05, building on the application identity boundary in decision 0002. It does not complete the entire D02/D05–D07 or publication work packages.

## Scope and boundaries

- Strict, bounded authoring manifest schemas and internal fixture bundles establish stable course/milestone/lesson/item identities. These are test content, not additional public courses.
- Provider-neutral PostgreSQL content identities, routes, versions and snapshot rows enforce same-course relationships, accepted snapshot immutability and access permissions. Supabase-specific role wiring remains in provider migrations.
- Listed published snapshots are readable publicly, including retained published versions. Draft/ready/invalid and withdrawn content require the mapped, active application owner. Owner status grants no direct browser writes.
- New migrations extend the merged identity schema; previously committed migrations are unchanged. Existing application IDs/preferences/quotas must survive upgrades.
- This section adds no upload endpoint, archive extraction, Markdown parser, renderer, publishing RPC, learner mutation, enrollment UI or production deployment. Stored AST fields are an accepted-snapshot persistence contract; structural database checks do not claim to sanitize Markdown or validate every AST node.

The manifest's first strict visual payload is the internal `state-ledger` fixture contract. Additional renderer-specific payload schemas will arrive with the parser/visual sections; unknown renderer payloads fail closed. Known demo bindings describe teaching-model references, not an implemented interactive UI. Course-specific 30-lesson adaptation checks remain separate from the generic manifest schema.

Semantic identity reuse cannot be inferred reliably from prose. Automated checks enforce stable IDs, parents and item kinds; editorial validation of whether a task changed meaning remains part of owner publication review.

## Verification and migration practice

Tests precede implementation. Unit tests cover schema boundaries and malformed relationships; real PostgreSQL tests cover constraints, permissions, state changes and immutability. Real Supabase Data API requests exercise anonymous, learner and owner access. Integration files execute serially because authentication configuration and owner assignment are singleton fixtures.

Run `npm run db:prepare` to assemble canonical migrations, apply new migrations to the existing local database to exercise upgrades, and also reset/replay from an empty local database. Generate database types twice and compare. `npm run verify` remains the section completion gate, including core migrations on vanilla PostgreSQL 18 and the existing identity regression suite. Database fixtures must be repeatable and must not reset learner rows.

Actual outcomes and any remaining limitations are recorded in `docs/verification/backend-02/README.md` and `BUILD_LOG.md` after execution.
