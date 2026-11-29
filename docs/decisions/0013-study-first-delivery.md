# Study-first delivery

Status: approved direction from the user on 29 November 2026: prioritize studying their courses in BuildTrail in the short term; deliver the broader platform capabilities later. This changes delivery scope/order, not the integrity or privacy requirements of shipped functionality. It supersedes the requirement in the earlier roadmap/read audit to finish all six read slices before staging. The frozen specifications remain unchanged and continue to describe the long-term product.

## Outcome

The immediate goal is a usable personal study application: open the real course, understand and carry out the lesson, record work, and return to the right place. The next deliverable must visibly advance that flow. A completed backend package alone is no longer the default unit of product progress.

The repository already contains tested accounts, versioned course storage, saved-work mutations and workspace reads. The source workspace contains one course, `courses/rate-limiter-python`, with all 30 lesson workbooks and the first-milestone starter. The application has not imported that content and has no frontend yet. Preserve existing source files; copy/adapt content into the application with provenance and stable IDs. Runtime/build must not depend on the parent workspace. Do not rewrite a finished course or hardcode the data model to one course.

## Short-term study release

Deliver these checkpoints in order, with deployment preparation alongside the reader rather than behind a separate backend backlog:

1. **Read and study locally:** establish the frontend using the agreed application architecture; import the preparation/shared rules, lessons 1–7 and the intentionally unfinished starter; render actual lesson content safely, with an outline, previous/next navigation, hints, readable code and working internal links. Verify keyboard use and a narrow/mobile layout. Clearly distinguish the initial seven-lesson preview from the complete course. This is the next implementation slice and first usable checkpoint.
2. **Save and return:** connect real login, workspace/private-state reads and the existing mutations for completion, notes, checklist, reflections/evidence and resume. Start with one lesson end to end, then reuse that flow. Include saved/saving/error states, safe retries, conflict handling and narrowly scoped draft recovery before relying on it for real study. Validate persistence after reload and account privacy. Implement only the read adapters required for these screens.
3. **Use the hosted app:** prepare hosted Supabase, app hosting, OAuth callback/configuration and private-response behavior alongside checkpoints 1–2. Launch initially for the user's study rather than advertising a completed public platform. Use a functioning supported OAuth provider first; the second provider need not block initial personal use. Deployment requires explicit authorization and available provider setup. Local study should not wait for those external inputs. Preserve a practical backup/recovery path before relying on hosted saved work.
4. **Complete the course experience:** adapt and verify all 30 lessons in the five defined milestones, preparation/references and starter links; finish basic reading preferences and required learning interactions. Bring the remaining lessons online in order while the user studies. Do not omit exercises, acceptance criteria, explanation prompts or teaching content. Keep usable static diagrams/examples; the full custom visual/interactive-demo program can follow. Completion of checkpoint 4 means the entire existing course is usable for study, not merely that seven lessons render.

The checkpoints are observable outcomes, not promises of a number of days. Do not repeat the earlier unsupported 6–10 week estimate or promise a hosted date before the first reader build and provider access are checked. Report actual progress, blockers and the next usable increment. After checkpoint 1, size the remaining immediate work using implementation evidence.

## Longer-term platform work

Retain these requirements in the backlog without making them prerequisites for the first personal study flow:

- Owner upload/validation/preview/publishing UI and general publication job orchestration. Initially use a documented, explicit trusted content import for the known course, preserving snapshot validation, version pins and authorization. It must not expose administrative credentials in the browser or mutate published snapshots in place.
- Broad catalogue pagination/discovery, a richer multi-course My Learning dashboard and archived-work browser. Keep the underlying course-aware identities; only the expansive UI/generalization is deferred. Do not hide retained saved work through destructive migration or course replacement.
- Full search, bespoke lesson visuals, the three interactive demonstrations and further polish. Necessary navigation, readable diagrams and accessible basic controls remain in the short-term scope.
- User-facing bulk import/export, automated account deletion and recovery workflows, extensive owner operations, additional-course tooling and broad public-pilot release evidence. These are deferred capabilities, not shipped features. Basic backup, truthful data handling and safe account access are still required when hosting personal data.

The full public release remains subject to the original release requirements and applicable human review. The personal study preview must not be represented as that completed release.

## Engineering boundaries

- Keep the existing backend, security rules, strict data validation, stable IDs, durable edition pins and revision-safe saves.
- Keep checks appropriate to shipped behavior and the full backend verification gate for backend changes. Do not optimize speed by removing tests, bypassing RLS or using administrative browser credentials.
- Avoid speculative endpoints and backend-only packages. A read contract is implemented with the screen that consumes it, unless a concrete dependency requires a smaller prerequisite.
- Keep single-agent implementation, visible progress and local verified commits. Push, PR creation and deployment still require the existing explicit authorization; this delivery decision does not grant standing deployment permission.
- Preserve original teaching sources and the frozen specification snapshots. Record adaptation provenance in the application. The first-milestone starter is intentionally unfinished: verify its expected initial failures, do not solve the learner's exercise as part of packaging it.
