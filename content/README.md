# Rate-limiter study course

`public/rate-limiter-python` is a complete supported-format directory bundle: 30 lessons across five milestones (7/7/6/5/5), 11 reference pages, and a standalone Python starter. The directory name describes the content boundary; it does not mean the course has been publicly deployed or licensed for redistribution.

```sh
npm run course:import -- content/public/rate-limiter-python
npm run course:import -- content/public/rate-limiter-python --publish --expected-active none --local
```

The first command only validates. The second writes the local database and immutable starter files under `.local/course-assets`. Repeating exactly the same import returns `unchanged`. Keep the database and file directory together for backup. See [importer operations](../docs/decisions/0014-trusted-course-importer.md).

The committed manifest is the identity source of truth. Preserve its UUIDs when editing the same teaching tasks. Published snapshots cannot be rewritten: use a new version label and the expected active version for later edits. Application build, tests and import do not read the parent workspace.

## Content preparation and review

Individual original lessons supplied the canonical bodies. Their top/bottom navigation moved to the manifest-driven outline; titles moved to metadata; bold section labels became headings. Prerequisites and working rules remain. Preparation and lesson 7 now use the standalone starter instead of owner paths or a downloaded third-party project. Other legacy references remain explicitly optional. Master-file duplicate lesson bodies and starter appendices were excluded; its teaching introduction, study schedule, shared rules and references were retained. Private progress and work logs were not copied.

[The adaptation report](reports/rate-limiter-python.json) records original file/block hashes and line spans, target sections, transformations and exclusions, plus the reviewed output inventory and hashes. The original limiter scaffold and 11 core tests remain byte-identical. The one-time authoring helper is not a runtime dependency or a second importer. Content edits must update the report and frozen output hashes after review; automated tests reject drift.

Each lesson has its original six checklist items, reflection prompt and a simple table of the evidence the learner should produce. These tables are explicitly instructions, not simulated or measured results. Edition 1.1.1 adds one explanatory diagram per lesson, using reusable process-flow, comparison and state-trace renderers. Text alternatives and equivalent tables accompany each diagram; edition 1.2.0 also binds the reusable token-bucket demonstration to lessons 11 and 12. The provenance report records these additions separately from the original conversion. The original source has explicit hint sections in 25 lessons; the conversion preserves them without inventing five extra hints.

## Starter verification

Python 3.10+ is required; this candidate was exercised on Linux with Python 3.14. Native Windows and the oldest supported interpreter have not been tested. No Python packages or external services are needed for lessons 1–7. Run from the starter directory:

```sh
python3 -m unittest discover -s course_tests -v
python3 -m unittest discover -s integration_tests -v
```

The untouched learner baseline deliberately fails: 11 core tests yield one pass and ten `NotImplementedError`s. Seven transport tests pass. One adapter test has 11 fixture subcases, each failing at the explicit learner TODO. The platform test verifies these exact outcomes so an accidental broken harness cannot masquerade as an expected exercise failure. A disposable solution outside the package was used to confirm all 19 test methods, including all 11 adapter subcases, can pass. Neither solution nor third-party implementation/fixtures are shipped.

Parsed invalid clock directives terminate with structured stderr and exit 2; malformed requests produce 400 without invoking learner code. Fixtures cover boundaries, fractional retry rounding, repeated rejection, idle jumps, client separation, anonymous identity, case-insensitive headers and routes that must not spend quota. Transport tests cover malformed envelopes, duplicate headers/JSON fields, bounded input, UTF-8 lengths and CRLF formatting.

## Release boundary

This is the owner's personal-study bundle. Original-file provenance does not grant redistribution rights. The starter reserves rights and records that distribution terms require owner confirmation before a public release; it does not claim an open-source licence. No third-party fixture files are redistributed. The local reader and starter downloads are implemented and verified. Hosted storage delivery remains a subsequent task.
