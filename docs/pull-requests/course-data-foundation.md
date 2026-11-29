# Prepare BuildTrail to store courses safely

## What this gives BuildTrail

BuildTrail now has the underlying storage and checks for courses, milestones and lessons. Lessons must belong to the correct course. Visitors can read published material, while unfinished drafts stay private. Accepted course versions cannot be silently rewritten underneath someone studying them, and older published versions can remain available.

There is no new screen in this change. It is backend groundwork, tested with small internal sample courses. The full rate-limiter course has not been imported, and the course reader and upload/publishing screens have not been built.

## Code changes

- Validate course descriptions: IDs, titles, lesson order, prerequisites, file paths and size limits.
- Store course identities separately from their versions, with related lessons, milestones, items, references, asset metadata and search records.
- Enforce public/owner read permissions and block direct browser edits.
- Protect accepted versions when edits and freezing happen at the same time.
- Preserve historical lesson URLs without revealing unpublished renamed URLs.
- Add internal sample bundles and real database/API tests.
- Document KISS, readability and useful class/function comments as coding standards.
- Lay out course SQL with one column or constraint per line and indented conditions and function bodies, so the rules are easy to review. This formatting preserves the existing SQL tokens and behavior.

The SQL is split into small files because the adopted policy requires one statement per migration. Canonical core SQL and Supabase-specific setup are separate; generated copies are checked automatically.

## Verification

The full local verification run passed: 105 unit tests, 20 real integration tests, 142 database assertions, eight tooling tests, plain PostgreSQL upgrade checks and both edit/freeze concurrency cases. Generated database types reproduce byte-for-byte. Independent review found no remaining must-fix issues after fixes for draft URL visibility and conflicting historical IDs.

These results are local. This file is the prepared PR description; the course branch has not been pushed and its remote CI has not run. No deployment is included.
