# BuildTrail database schema guide

BuildTrail currently has **28 application tables** covering accounts, courses and study records: 13 course/import tables, six account tables, six enrollment/learner-work tables, two private retry/rate tables and one Supabase configuration table. This describes the implemented backend foundation, not the complete future platform. Supabase-managed internal tables are outside this count.

The main design decision is that **a course or lesson keeps its identity, while its content can have multiple versions**. That lets us publish updates while retaining older material.

## Reading the diagrams

The diagrams show the main relationships and selected fields. They are split into focused views for readability; they do not repeat every composite foreign key or validation rule.

- `||` means exactly one, `o|` means zero or one, and `o{` means zero or many.
- `PK` means primary key, `FK` means foreign key, and `UK` means unique key.
- Multiple `PK` fields together identify one row.
- Mermaid diagrams render in GitHub and Markdown previews that support Mermaid.

## Accounts and login identities

```mermaid
erDiagram
    app_users ||--o{ auth_identities : "has login mappings"
    app_users ||--o| profiles : "has profile"
    app_users ||--o| user_preferences : "has preferences"
    app_users ||--o| user_quotas : "has usage counters"
    app_users ||--o| platform_owner : "may be assigned owner"

    app_users {
        uuid id PK
        timestamptz created_at
    }
    auth_identities {
        text provider PK
        text issuer PK
        text subject PK
        uuid user_id FK
    }
    profiles {
        uuid user_id PK,FK
        text display_name
        text account_state
    }
    user_preferences {
        uuid user_id PK,FK
        text theme
        text reading_size
        text reading_font
        boolean focus
        bigint revision
    }
    user_quotas {
        uuid user_id PK,FK
        bigint text_bytes
        integer study_record_count
        integer enrollment_count
    }
    platform_owner {
        smallint id PK
        uuid user_id FK
    }
```

| Table                  | Namespace | Purpose                                                                                                                                               |
| ---------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app_users`            | `private` | The permanent BuildTrail user ID.                                                                                                                     |
| `auth_identities`      | `private` | Connects a login provider's identity to that BuildTrail user.                                                                                         |
| `profiles`             | `public`  | Display name and whether the account is active or being deleted.                                                                                      |
| `user_preferences`     | `public`  | Reading and appearance settings.                                                                                                                      |
| `user_quotas`          | `private` | Counters for storage and usage limits. Start lesson updates enrollment and progress usage.                                                            |
| `platform_owner`       | `private` | Identifies the single platform owner. Signing up does not make someone the owner.                                                                     |
| `supabase_auth_config` | `private` | Stores the trusted Supabase issuer for this installation. A standalone configuration table with no foreign-key relationship, so it has no line above. |

For example, your Supabase login maps to a BuildTrail user ID. If we replace Supabase, we preserve that BuildTrail ID and establish a replacement login mapping.

The diagram shows what the foreign keys allow. Normal account provisioning also creates the profile and quota row. One user can have multiple explicitly linked login identities. Deleting a provider login removes its mapping without deleting the BuildTrail account's data.

`platform_owner` permits at most one row across the platform, and `supabase_auth_config` also permits at most one row. Owner access additionally requires an active profile.

## Courses and release content

```mermaid
erDiagram
    courses ||--o{ course_routes : "has URL names"
    courses ||--o{ course_versions : "has releases"
    course_versions ||--o| course_imports : "retains accepted manifest"
    course_versions ||--o{ milestone_versions : "contains milestones"
    milestone_versions ||--o{ lesson_versions : "groups lessons"
    lesson_versions ||--o{ item_versions : "contains items"
    course_versions ||--o{ reference_versions : "contains references"
    course_versions ||--o{ asset_versions : "lists files"
    course_versions ||--o{ search_documents : "contains search text"

    courses {
        uuid id PK
        text slug UK
        text visibility
        uuid active_version_id FK
    }
    course_routes {
        text slug PK
        uuid course_id FK
        boolean is_canonical
    }
    course_versions {
        uuid id PK
        uuid course_id FK
        text version_label
        text state
        text title
        text summary
        jsonb metadata
    }
    course_imports {
        uuid version_id PK,FK
        jsonb manifest
    }
    milestone_versions {
        uuid version_id PK,FK
        uuid milestone_id PK
        uuid course_id FK
        text title
        integer position
    }
    lesson_versions {
        uuid version_id PK,FK
        uuid lesson_id PK,FK
        uuid milestone_id FK
        text title
        text body_markdown
        jsonb canonical_ast
    }
    item_versions {
        uuid version_id PK,FK
        uuid lesson_id PK,FK
        uuid item_id PK,FK
        text kind
        text label
    }
```

The 12 reader-facing course tables are in `public`, with access controlled by permissions and row-level policies. `private.course_imports` adds a frozen accepted manifest per imported version, preserving visual/demo data, provenance and structural identity history. It is unavailable to ordinary browser roles.

| Table                | Purpose                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `courses`            | The permanent course record, such as “Build a Rate Limiter.”                                                              |
| `course_routes`      | Maps current and historical URL names to that course.                                                                     |
| `course_versions`    | A particular release, such as `1.0.0` or `1.1.0`, including its title, summary and metadata.                              |
| `milestone_versions` | The milestones and their order within that release.                                                                       |
| `lesson_versions`    | The lesson's title, content, position and milestone within that release.                                                  |
| `item_versions`      | Sections, checklist items and reflection prompts inside a lesson. These are content definitions, not a learner's answers. |
| `reference_versions` | Supporting reference pages belonging to a release.                                                                        |
| `asset_versions`     | File metadata: storage path, type, size and checksum. File bytes are not stored in this table.                            |
| `search_documents`   | Searchable plain text associated with a lesson or reference page. A lesson search entry can also identify a section.      |

`courses.active_version_id` points back to the selected published release. This extra relationship is omitted from the diagram to keep it readable. The database requires the selected release to belong to the **same course**. It can be null before the first publication.

`canonical_ast` is a structured representation of content intended for rendering. The trusted importer now produces validated AST data; the reader/renderer remains future work. Stored hashes do not by themselves prove that content has passed parser validation.

See [the trusted importer guide](decisions/0014-trusted-course-importer.md) for publication, local file storage and retry behavior.

The diagram allows an empty draft. Accepting a version as `ready` requires at least one lesson and registered lesson routes.

## Stable lesson and item identities

```mermaid
erDiagram
    courses ||--o{ lesson_identities : "owns permanent lesson IDs"
    lesson_identities ||--o{ lesson_versions : "appears in releases"
    lesson_identities ||--o{ lesson_routes : "has URL names"
    lesson_identities ||--o{ item_identities : "owns permanent item IDs"
    item_identities ||--o{ item_versions : "appears in releases"

    lesson_identities {
        uuid course_id PK,FK
        uuid lesson_id PK
    }
    lesson_routes {
        uuid course_id PK,FK
        text slug PK
        uuid lesson_id FK
    }
    item_identities {
        uuid course_id PK,FK
        uuid lesson_id PK,FK
        uuid item_id PK
        text kind
    }
```

| Table               | Purpose                                                                                                   |
| ------------------- | --------------------------------------------------------------------------------------------------------- |
| `lesson_identities` | Recognises the same lesson across course releases.                                                        |
| `item_identities`   | Recognises the same section, checklist item or reflection prompt across releases; its kind cannot change. |
| `lesson_routes`     | Maps current and historical lesson URL names to a stable lesson within its course.                        |

Imagine this course update:

| Record          | Release `1.0.0`      | Release `1.1.0`      |
| --------------- | -------------------- | -------------------- |
| Course identity | Course A             | Same Course A        |
| Course version  | Version V1           | New Version V2       |
| Lesson identity | Lesson L1            | Same Lesson L1       |
| Lesson content  | Original explanation | Improved explanation |
| Lesson URL      | `intro`              | `introduction`       |

There is **one `lesson_identities` row** for L1 and **two `lesson_versions` rows**: `(V1, L1)` and `(V2, L1)`.

The URL registry can retain both names for L1. A draft's new URL stays private until it appears in readable published content. A retained URL cannot be reassigned to another lesson.

This identity separation attaches learner progress to a recognisable lesson as content evolves. **Starting lessons, editing progress status and setting review flags are implemented; other learner-save APIs remain future work.** Automated checks protect IDs, parents and kinds; deciding whether rewritten content still means the same task also requires editorial review.

## Enrollment and the edition a learner keeps

```mermaid
erDiagram
    app_users ||--o{ enrollments : "has course workspaces"
    courses ||--o{ enrollments : "has learners"
    course_versions ||--o{ enrollments : "pins published edition"

    enrollments {
        uuid user_id PK,FK
        uuid course_id PK,FK
        uuid pinned_version_id FK
        bigint workspace_epoch
        bigint workspace_revision
        bigint navigation_revision
        uuid last_lesson_id FK
        uuid last_section_id FK
        timestamptz last_activity_at
        uuid_array expanded_milestone_ids
    }
```

`public.enrollments` stores one workspace per application user and course. Its `pinned_version_id` identifies a published edition of that same course. If learner A starts edition 1.0.0 and the owner later publishes 1.1.0, A's pin stays on 1.0.0. The course's active pointer and the learner's pin serve different purposes: the first chooses the current edition for new learners, while the second preserves an existing learner's edition.

The row stores resume/navigation state and workspace counters. Resume lesson/section and expanded milestones must belong to the pinned edition. Counter values cannot decrease. Start lesson checks the expected workspace epoch and returns counters as decimal strings, preserving PostgreSQL bigint precision. `touch_resume` saves readable lesson/section and database activity; `save_navigation` saves expanded milestones using navigation revision CAS. Neither changes progress.

A learner can read only their own enrollment while their account is active. An owner cannot read other learners' enrollments. Withdrawal preserves the private enrollment but still blocks the learner's access to withdrawn content. Provider unlinking preserves the row; deleting the BuildTrail account cascades its removal. Ordinary enrollment deletion and in-place pin changes are blocked.

**Start lesson now creates enrollment through an authorized API.** Creation, quota accounting, retries and version choice happen in one transaction. Direct trusted test inserts do not invoke that accounting; production callers must use the RPC. An explicit switch to another edition is not implemented.

## Rules beyond the diagrams

- **Same-course relationships:** composite foreign keys prevent a lesson from pointing to another course's version or milestone. The fields of the composite reference are checked together.
- **Frozen content:** once a version is `ready` or `published`, its content cannot be edited in place. Updates require a new version. A ready version can be published with its publication timestamp without changing its content.
- **Public visibility:** visitors can read published versions of a listed course that has an active published version, including retained older releases.
- **Private drafts:** draft, ready, invalid and withdrawn content requires the mapped, active platform owner for reads.
- **Write protection:** browser users, including the owner, cannot directly edit these tables. The publishing workflow still needs to be built.
- **Historical protection:** stable lesson/item identities and historical routes cannot be silently reassigned. Accepted snapshots are retained.
- **Concurrent edits:** child-content writes lock their parent version so an edit cannot slip through while the version is being frozen.
- **Search sources:** each search document refers to either a lesson or a reference in the same course release. An optional lesson section must refer to an item of kind `section`.

`public` and `private` are PostgreSQL namespaces. **A table being in `public` does not mean everyone can read it**; permissions and row-level policies determine access. Private mappings, configuration, quota counters and owner assignment are outside the exposed application table namespace.

Enrollment now connects a user to a course and a fixed published edition. Owner authorization remains a platform-wide check, not a course ownership foreign key.

## Implemented scope and remaining work

The implemented backend supports **accounts, protected versioned course storage, durable enrollment, starting lessons and editing status/review flags**. Starting creates progress, saves resume position and handles retries. Private notes, reflections, evidence, checklist answers and explicit resume/navigation saves are also implemented. Uploads and the publishing interface remain ahead. There is no learner UI yet.

## How Supabase fits with ordinary PostgreSQL

**Supabase uses PostgreSQL as its database**, so ordinary PostgreSQL SQL is exactly what its database migrations should contain. Supabase adds authentication, a Data API and tooling around that database.

| Location                                 | Responsibility                                                                                                                               |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `database/migrations/core`               | Defines BuildTrail tables, constraints, functions and access rules using ordinary PostgreSQL, without Supabase-specific identities or roles. |
| `database/migrations/providers/supabase` | Connects the core design to Supabase authentication and roles such as `anon` and `authenticated`.                                            |
| `database/supabase/migrations`           | Holds generated copies of both sets for the Supabase migration runner. Edit the canonical files above, not these generated copies.           |

```mermaid
flowchart TD
    A["BuildTrail core SQL"] --> C["npm run db:prepare"]
    B["Supabase-specific SQL"] --> C
    C --> D["database/supabase/migrations"]
    D --> E["Supabase migration runner"]
    E --> F["PostgreSQL database inside Supabase"]
```

`npm run db:prepare` assembles files; it does **not** apply SQL to a database. `npm run db:check` verifies that the generated copies match their canonical sources and that each migration has one top-level statement. Applying migrations is a separate operation against a selected local or hosted database. Database migrations run during database setup or upgrades, not each time someone opens a lesson.

Supabase supplies these surrounding services:

- **Authentication:** signs users in and issues login tokens. Our adapter maps the verified provider identity to a permanent BuildTrail user ID.
- **Data API:** exposes permitted database operations over HTTP. Database grants and row-level security still determine what the caller can access.
- **Local tooling:** starts the local Supabase stack and provides the migration runner. A hosted Supabase project uses its own database and configuration.

For example, `create table public.courses (...)` creates an ordinary PostgreSQL table. Supabase's Data API can expose that table through the exposed `public` schema, while our permissions and row-level policies decide which records a visitor may read. Creating the table does not grant unrestricted access or implement a course reader screen.

This separation keeps BuildTrail's data model independent of its first provider. Moving away from Supabase while retaining PostgreSQL could preserve much of the core schema, but would still require replacing authentication and Data API integrations, installing the new identity resolver, configuring roles and migrating login mappings. Access-control tests must pass before switching providers; changing a connection string alone is insufficient.

## Implementation references

- [Canonical core migrations](../database/migrations/core)
- [Supabase-specific migrations](../database/migrations/providers/supabase)
- [Portable application identity decision](decisions/0002-portable-application-identity.md)
- [Enrollment version pinning decision](decisions/0004-enrollment-version-pinning.md)
- [Course foundation decision](decisions/0003-course-data-foundation.md)
- [Course verification record](verification/backend-02/README.md)

Update this guide alongside future schema changes so the diagrams continue to describe implemented behavior.

## Learner records and safe retries

```mermaid
erDiagram
    enrollments ||--o{ checklist_answers : "contains private checklist state"
    item_identities ||--o{ checklist_answers : "identifies checklist item"
    enrollments ||--o{ reflection_answers : "contains private answers"
    item_identities ||--o{ reflection_answers : "identifies reflection prompt"
    enrollments ||--o{ lesson_evidence : "contains private evidence"
    lesson_identities ||--o{ lesson_evidence : "identifies stable lesson"
    enrollments ||--o{ lesson_notes : "contains private notes"
    lesson_identities ||--o{ lesson_notes : "identifies stable lesson"
    enrollments ||--o{ lesson_progress : "contains learner progress"
    lesson_identities ||--o{ lesson_progress : "identifies stable lesson"
    lesson_versions o|--o{ lesson_progress : "records completion edition"
    app_users ||--o{ mutation_receipts : "owns retry acknowledgements"
    app_users ||--o{ security_counters : "has request budgets"

    lesson_progress {
        uuid user_id PK,FK
        uuid course_id PK,FK
        uuid lesson_id PK,FK
        text status
        timestamptz completed_at
        uuid completed_version_id FK
        boolean needs_review
        bigint revision
        timestamptz updated_at
    }
    lesson_notes {
        uuid user_id PK,FK
        uuid course_id PK,FK
        uuid lesson_id PK,FK
        text body
        bigint revision
        timestamptz updated_at
    }
    reflection_answers {
        uuid user_id PK,FK
        uuid course_id PK,FK
        uuid lesson_id PK,FK
        uuid item_id PK,FK
        text kind "fixed reflection"
        text body
        bigint revision
        timestamptz updated_at
    }
    lesson_evidence {
        uuid user_id PK,FK
        uuid course_id PK,FK
        uuid lesson_id PK,FK
        text body
        bigint revision
        timestamptz updated_at
    }
    checklist_answers {
        uuid user_id PK,FK
        uuid course_id PK,FK
        uuid lesson_id PK,FK
        uuid item_id PK,FK
        text kind "fixed checklist"
        boolean checked
        bigint revision
        timestamptz updated_at
    }
    mutation_receipts {
        uuid user_id PK,FK
        uuid mutation_id PK
        text operation
        text request_hash
        jsonb result
        timestamptz created_at
        timestamptz expires_at
    }
    security_counters {
        uuid user_id PK,FK
        text action PK
        numeric tokens
        timestamptz updated_at
    }
```

| Table                       | Plain-English purpose                                                                                          |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `public.reflection_answers` | Stores private text and an independent revision for each stable reflection prompt.                             |
| `public.lesson_evidence`    | Stores private plain-text self-report with its own revision, separate from notes and completion.               |
| `public.checklist_answers`  | Stores an explicit boolean and independent revision for each stable checklist item.                            |
| `public.lesson_notes`       | Stores exact private note text, its revision and update time; clearing retains the row.                        |
| `public.lesson_progress`    | Records whether this learner has started or completed this stable lesson, plus completion and review metadata. |
| `private.mutation_receipts` | Remembers a successful request for seven days so retrying it cannot create duplicate work.                     |
| `private.security_counters` | Holds each learner's request and study-attempt budgets; clients cannot edit these.                             |

The progress-to-enrollment key includes user and course. The completion reference includes course, edition and lesson; it is absent until completion. A progress row can only exist within an enrollment. Account deletion cascades through enrollment to progress, and directly to the private operational rows.

For example, the first Start lesson request creates one enrollment, one in-progress row and one receipt. If its response is lost, sending the same mutation ID (`mutationId`) again returns the saved acknowledgement. It adds no rows or usage. A different new start advances workspace activity but leaves an already completed lesson completed.

The start operation is `public.start_lesson`, used by `POST /api/v1/lessons/start` and available as a caller-scoped Supabase RPC. Ordinary clients cannot write these tables directly. See [the start lesson decision](decisions/0005-start-lesson.md) for locking, quota, expiry and response rules.

## Lesson status and review edits

`set_lesson_status` and `set_review_flag` now edit `lesson_progress` through caller-scoped RPCs. Both compare the workspace epoch and progress revision, share the existing receipt/rate/quota protocol, and preserve course edition pins. Status edits preserve review flags; review edits preserve status and completion. Completion sets database time and edition; reversing it clears both. No-op saves preserve revisions and timestamps. These operations leave enrollment navigation/activity unchanged.

No new tables are introduced. A private transaction helper and two public RPCs are added through forward core migrations, with separate Supabase grants. See [decision 0006](decisions/0006-lesson-progress.md) for retained-work rules and the [request guide](verification/backend-05/README.md) to try the endpoints.

## Private lesson notes

`public.lesson_notes` stores one exact text body per application user/course/lesson, referencing the enrollment and stable lesson identity. Its revision starts at 1; clearing retains the row and increases revision. Self-only RLS protects reads and all direct browser writes are denied. Application-account deletion cascades notes.

`public.save_note` validates text and epoch/note revision, adjusts account text bytes by the actual UTF-8 delta, and counts only new records. It uses the existing retry receipts, account locks and rate budgets. Receipts and acknowledgements exclude private text. New notes require readable pinned content; existing notes remain editable after withdrawal. Progress and navigation are unchanged.

Large notes travel through the authenticated Supabase RPC, as specified, rather than the HTTP metadata routes. See [decision 0007](decisions/0007-lesson-notes.md) and the [local request guide](verification/backend-06/README.md).

## Private reflection answers

`public.reflection_answers` adds an item ID to the learner/course/lesson key. A fixed reflection kind and composite stable-item foreign key prevent cross-lesson or wrong-kind answers. `save_reflection` creates answers only for reflection prompts in readable enrolled snapshots, keeps retained answers editable after withdrawal, and shares the account text quota with notes. Each answer has an independent revision; saving never changes progress or navigation. Reads are self-only, direct writes are denied, and application deletion cascades answers. See [decision 0008](decisions/0008-lesson-reflections.md) and the [RPC/read guide](verification/backend-07/README.md).

## Private lesson evidence

`public.lesson_evidence` stores one plain-text self-report per application user/course/lesson, with its own revision. It references enrollment and stable lesson identity. `save_evidence` uses the same strict body/envelope validation as notes, accounts for actual UTF-8 byte changes in the shared note/reflection/evidence quota, and uses the common epoch, receipt, lock and rate rules. Clearing retains the row. Evidence does not change notes, completion, review flags or navigation and does not execute attachments or grade work. Self-only RLS, denied direct writes, retained private edits and account-deletion cascades match notes. See [decision 0009](decisions/0009-lesson-evidence.md) and the [RPC/read guide](verification/backend-08/README.md).

## Private checklist answers

`public.checklist_answers` stores one explicit checked/unchecked value per application user/course/lesson/item. Fixed checklist kind and a composite stable-item foreign key prevent wrong-kind and cross-lesson records. `set_checklist` saves one item with independent revision checks, shared workspace epoch and retry rules, and the common enrollment/record quotas. False is stored rather than deleted, consumes one record slot and uses no text bytes. Checklist changes do not set completion or change other records/navigation. New answers require the item in the readable enrolled snapshot; existing answers remain editable after withdrawal. Reads are self-only, direct writes are denied and application-account deletion cascades rows. See [decision 0010](decisions/0010-checklist-answers.md) and the [RPC/read guide](verification/backend-09/README.md).

## Explicit resume and navigation

`touch_resume` and `save_navigation` update the existing enrollment row through the authenticated RPC boundary. Resume records a readable pinned lesson/section and DB activity using last-committed position. Expanded milestones require distinct IDs in that edition and navigation revision CAS; changes increment navigation and workspace revisions, while no-ops preserve them. The two operations preserve each other's fields and all study records. New enrollment consumes only enrollment quota; retained expanded groups remain editable after withdrawal. Both use the common epoch, receipt, rate and account-lock rules. See [decision 0011](decisions/0011-resume-navigation.md) and the [RPC/read guide](verification/backend-10/README.md).

## Account settings saves

`save_preferences` updates the existing `user_preferences` row using a nonempty allowlisted patch and expected revision. First saves create revision one from the virtual defaults; later no-ops preserve revision/time. `save_profile_name` changes only `profiles.display_name` and its database timestamp, with last-committed value semantics and exact nullable Unicode text. It takes a profile write lock before quota to avoid shared-lock upgrades. Neither command changes course work or quota totals. Both use authenticated identity, receipts and shared rate budgets; name acknowledgements/receipts exclude personal text. The existing self-only RLS remains. See [decision 0012](decisions/0012-account-settings.md) and the [usage guide](verification/backend-11/README.md).

## Workspace descriptor read

`public.read_workspace(target_course_id)` exposes the provider-neutral `private.read_workspace` reader only to authenticated callers. It reads the caller's existing enrollment or virtual defaults for a listed course's active published version, without creating rows. Revisions are decimal strings; a retained pin survives withdrawal but does not grant content access. No tables are added. See [backend section 12](verification/backend-12/README.md) for fields, denials, privacy and validation.
