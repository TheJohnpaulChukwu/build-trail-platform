# Study-first delivery

Status: approved direction from the user on 29 November 2026: prioritize studying their courses in BuildTrail in the short term; deliver the broader platform capabilities later. Clarified by the user the same day: build a reusable course-import-to-study platform; lesson count is not a platform development milestone. This changes delivery scope/order, not the integrity or privacy requirements of shipped functionality. It supersedes the requirement in the earlier roadmap/read audit to finish all six read slices before staging. The frozen specifications remain unchanged and continue to describe the long-term product.

## Outcome

The immediate goal is a usable personal study application: open the real course, understand and carry out the lesson, record work, and return to the right place. The next deliverable must visibly advance that flow. A completed backend package alone is no longer the default unit of product progress.

The repository already contains tested accounts, versioned course storage, saved-work mutations and workspace reads. The source workspace contains one course, `courses/rate-limiter-python`, with all 30 lesson workbooks and the first-milestone starter. The application has not imported that content and has no frontend yet. Preserve existing source files; copy/adapt content into the application with provenance and stable IDs. Runtime/build must not depend on the parent workspace. Do not rewrite a finished course or hardcode the data model to one course.

## Short-term platform release

Build one complete **import → browse/read → study/save → return** flow for courses in the supported format. The importer and reader must be data-driven; adding a conforming course or lesson must not require new page code, routes hardcoded to its title, or a rebuild of the platform's features.

1. **P1 — Import and read a course:** implement a documented trusted operator import command for the existing manifest/content format, validation and versioned storage, plus the shared frontend reader. The reader provides a course list/selection, outline, previous/next navigation, headings, hints, readable code, references/starter links and useful errors. Render content safely and verify keyboard/mobile usability. Use representative lessons to develop/test this flow, not as a release restriction. This is the next bounded vertical slice; backend/schema work is limited to its actual dependencies.
2. **P2 — Study, save and resume:** connect real login and existing saves for completion, notes, checklist, reflections/evidence and resume, plus reading preferences. Include saved/saving/error states, receipt-safe retries, conflict handling, scoped draft recovery and persistence after reload. Use workspace/private-state reads needed by those screens and enforce account isolation.
3. **P3 — Deploy and use:** prepare hosted Supabase, app hosting, OAuth callbacks and backup/recovery alongside P1/P2. Verify one supported OAuth provider and the full import-to-study flow on the hosted app before relying on it for study. The second provider and public-platform launch do not block first personal use. Deployment still needs explicit authorization and provider access; local development need not wait for them.

A trusted command is the initial course upload mechanism, not a promise of an upload screen. It must accept supported course bundles without editing importer/reader code per course. Document the invocation, format, validation errors and safe publication/version behavior. It must reject invalid/unsafe input before exposing content, preserve stable IDs and existing learner pins, avoid editing published snapshots, and handle repeats/failures safely. Administrative credentials stay in trusted tooling. A full owner upload/preview/publishing UI is later work.

Acceptance uses two differently sized courses: the real course and a small synthetic fixture, to demonstrate no hardcoded lesson/milestone counts. Once the existing course is converted to the supported format and validates, import all 30 lessons through the same path; there is no separate platform-development milestone for lessons 8–30. Basic selection/navigation across imported courses belongs in P1, even though advanced discovery and dashboards are deferred.

## Platform work versus content work

Estimate platform work by the importer, shared renderer/navigation, saved-work UI and deployment, with verification included. Estimate content conversion/validation separately: manifest metadata and stable IDs, source mapping, supported Markdown/AST, links, assets and starter packaging. Existing Markdown is not assumed to be a valid bundle without that check. Preserve source material and all teaching prompts; do not rewrite the course to make the app easier to build.

Lesson count/length can affect conversion effort, import volume, performance and content QA within supported limits. It does not imply separate reader implementation per lesson. A newly requested content type or bespoke interactive demonstration is additional capability work and must be called out separately. Respect existing bounded bundle/content limits; do not promise arbitrary formats or unlimited size.

Small fixtures and selected real lessons are development/test inputs only. They must not become arbitrary study-access limits or a sequence of release milestones. No unsupported calendar estimate replaces this breakdown; size remaining work after the import/reader slice demonstrates the actual dependencies, and report content preparation separately from platform implementation.

## Longer-term platform work

Retain these requirements in the backlog without making them prerequisites for the first personal study flow:

- Owner upload/validation/preview/publishing UI and general publication job orchestration. Initially use a documented, explicit trusted content import for supported courses, preserving snapshot validation, version pins and authorization. It must not expose administrative credentials in the browser or mutate published snapshots in place.
- Broad catalogue pagination/discovery, a richer multi-course My Learning dashboard and archived-work browser. Keep the underlying course-aware identities; only the expansive UI/generalization is deferred. Do not hide retained saved work through destructive migration or course replacement.
- Full search, bespoke lesson visuals, the three interactive demonstrations and further polish. Necessary navigation, readable diagrams and accessible basic controls remain in the short-term scope.
- User-facing bulk import/export, automated account deletion and recovery workflows, extensive owner operations, advanced course-authoring tooling and broad public-pilot release evidence. These are deferred capabilities, not shipped features. Basic backup, truthful data handling and safe account access are still required when hosting personal data.

The full public release remains subject to the original release requirements and applicable human review. The personal study preview must not be represented as that completed release.

## Engineering boundaries

- Keep the existing backend, security rules, strict data validation, stable IDs, durable edition pins and revision-safe saves.
- Keep checks appropriate to shipped behavior and the full backend verification gate for backend changes. Do not optimize speed by removing tests, bypassing RLS or using administrative browser credentials.
- Avoid speculative endpoints and backend-only packages. A read contract is implemented with the screen that consumes it, unless a concrete dependency requires a smaller prerequisite.
- Keep single-agent implementation, visible progress and local verified commits. Push, PR creation and deployment still require the existing explicit authorization; this delivery decision does not grant standing deployment permission.
- Preserve original teaching sources and the frozen specification snapshots. Record adaptation provenance in the application. The first-milestone starter is intentionally unfinished: verify its expected initial failures, do not solve the learner's exercise as part of packaging it.
