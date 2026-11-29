# Start lessons with durable enrollment and safe retries

A learner can now start a published lesson through the backend. Their first start creates enrollment and in-progress status together; later starts preserve their course edition and any completed status while updating where they left off. Retrying after a lost response returns the original acknowledgement without duplicating work or usage.

For example, a learner who started edition 1.0.0 keeps it after 1.1.0 becomes current. Starting a completed lesson again leaves it completed. A stale workspace, withdrawn lesson or mismatched edition is rejected without partially saving learner work.

This is a callable backend feature, with no reader UI yet. Other saves, completion editing, publishing and hosted deployment remain later work.

## What changed

- Added `POST /api/v1/lessons/start`, strict request/response contracts and a caller-scoped Supabase adapter using the public project key.
- Added protected progress storage and the transactional `start_lesson` RPC. Private receipts make retries safe; database locks serialize simultaneous starts and account deletion.
- Enforced existing enrollment/record limits, backfilled prior enrollment usage, and added bounded study/request budgets. Expected rejected attempts retain their rate accounting.
- Updated the schema diagrams, roadmap, decision and runnable verification guide. Core migrations remain ordinary PostgreSQL, separate from Supabase grants.

## Validation

Final verification evidence is recorded in [the section verification guide](../verification/backend-04/README.md). Tests cover real Auth/Data API/HTTP, repeated and simultaneous requests, version pins, completed progress, access isolation, quotas, overflow, rate limits, upgrades and vanilla PostgreSQL execution.

## Review focus

Check the user-visible edition/retry behavior and the transaction's lock/order rules. Receipts last seven days; a replay acknowledges the previous action even if the course was subsequently withdrawn. It still requires an active mapped account. Production edge controls and inactive-account expired-receipt cleanup remain deployment work, as documented in the decision.
