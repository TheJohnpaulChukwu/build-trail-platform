# BuildTrail

An online platform for learning software engineering by building projects.

The backend provides a TypeScript HTTP service, PostgreSQL-owned application identities, a Supabase authentication adapter, and a course data foundation. Strict manifests, versioned courses, durable enrollment, Start lesson, status editing, review flags, private lesson notes, reflection answers, lesson evidence, checklist answers and explicit resume/navigation saves, reading preferences and profile-name saves are implemented. A trusted course importer and the complete 30-lesson rate-limiter bundle are also implemented. See [course setup and content evidence](content/README.md). Frontend bootstrap is available; study screens, browser publishing UI and hosted deployment are subsequent sections.

## Repository layout

One Git repository, npm package and lockfile keep setup simple. Run all npm commands from this repository root.

```text
frontend/    Browser source, HTML, Vite/TypeScript config and browser tests
backend/     Server source, API entry points, TypeScript config and backend tests
shared/      Runtime contracts and generated database types used across modules
database/    Canonical SQL, native database tests and Supabase config/migrations/tests
content/     Importable course bundles and course documentation
docs/        Roadmap, decisions, operating guides and frozen specifications
scripts/     Repository-wide development, import and verification commands
```

See [module boundaries and path migration](docs/decisions/0016-repository-modules.md). These are folders in one application, not separate Git submodules or independently deployed services.

## Local setup

Use the Node version in `.nvmrc`, npm 11, Python 3.10+ (for the course starter verification), and a running Docker-compatible container engine. The Supabase wrapper automatically detects the current user's rootless Podman socket when Docker is unavailable.

```sh
npm ci
npm run db:start
cp .env.example .env
```

Set `SUPABASE_PUBLISHABLE_KEY` in `.env` to the local anonymous/public key shown by `node scripts/supabase.mjs status`. Never put the service-role key in the application's environment. Keep `.env` untracked. Run `npm run dev:api` in one terminal (API on `127.0.0.1:3001`) and `npm run dev` in another (frontend on `http://127.0.0.1:5173`). The frontend proxies `/api` to the backend. `/connection` is a development-only connection check; `/courses` opens the imported course catalogue and lesson reader. See [frontend setup](docs/decisions/0015-frontend-setup.md). The development-only `/design-preview` route shows the [design foundation](docs/decisions/0017-design-foundation.md) with real lesson excerpts, light/dark themes and responsive layout; it does not load live course data or save study work.

- `GET /api/v1/content/{courses,course,outline,lesson,reference}`: public course reads with explicit version pins; see [contracts and scope](docs/decisions/0018-public-reading-apis.md) and [trying the endpoints](docs/verification/reading-apis/README.md).
- `GET /api/v1/health`: liveness and release identifier; does not claim database readiness.
- `GET /api/v1/me`: verified bearer required; returns only the caller's normalized account context.
- `POST /api/v1/lessons/start`: verified bearer and matching idempotency header required; starts a published lesson, preserves edition/completion and saves resume position. See the [request example and verification guide](docs/verification/backend-04/README.md).

For learner sign-in, copy `frontend/.env.example` to `frontend/.env.local` and set its two public values from local CLI status. Restart Vite after configuration changes. Without these values, public reading still works and sign-in explains that it is unconfigured. Google/GitHub also need provider configuration; neither is enabled by default. See [learner authentication](docs/decisions/0020-learner-authentication.md) for redirects, verification and remaining release checks.

The local stack runs PostgreSQL, Auth and the Data API. Unused Storage, Realtime, Studio, Edge Functions, analytics and mail services are disabled for this section. Local password identities are synthetic integration fixtures; production OAuth setup remains future work.

## Verification

```sh
npm run verify
npm run db:types
```

`verify` checks migration assembly, tooling, formatting, lint, strict types, unit tests, core migrations on vanilla PostgreSQL 18, pgTAP database tests, real snapshot-freeze and learner-start concurrency checks, real HTTP/Auth/Data API integration tests with per-file coverage thresholds, and compilation. Integration tests refuse non-loopback targets, create disposable identities, and clean them up. They obtain local fixture administrative credentials in memory from CLI status; the application uses only the public project key and caller token.

`npm run db:reset` destroys and recreates this project's local database and applies the repository migrations. Use it only when local data is disposable. `npm run db:stop` stops this project's containers. Database types are generated from the local schema and checked in. CI checks that regeneration does not change them. Run integration/coverage suites serially: they temporarily modify the local authentication configuration.

## Database portability

BuildTrail user IDs belong to the application. Private mappings connect `(provider, issuer, subject)` to those IDs; removing a provider login retains application data. The API returns the application UUID. Supabase SDK calls are confined to backend adapters. See the [approved identity design](docs/decisions/0002-portable-application-identity.md) for trust boundaries, deletion and recovery.

Edit canonical one-statement SQL files under `database/migrations/core` or `database/migrations/providers/supabase`, then run `npm run db:prepare`. Generated copies in `database/supabase/migrations` are checked by `npm run db:check`. `npm run test:core-db` tests the core without Supabase using a disposable, digest-pinned vanilla PostgreSQL container.

`db:start` and `db:reset` also configure the local authentication issuer from CLI status. They refuse to silently rebind an existing different issuer. Hosted configuration is a separate explicit operator step.

## Course data foundation

`shared/contracts/content/manifest.ts` validates bounded authoring manifests, stable identities and course relationships. Synthetic one-lesson and two-lesson bundles in `backend/tests/fixtures/content` are internal contract fixtures, not published courses. Their README records the limited visual registry and validation boundaries.

Course, route, version, milestone, lesson, item, reference, asset and search records are protected by composite foreign keys and read policies. Listed published snapshots are public; drafts and withdrawn content require the active application owner. Accepted snapshots are immutable. Direct browser writes are denied even for the owner. This section exposes table reads through Supabase; it adds no publishing or catalogue HTTP endpoint.

`npm run test:content-concurrency` exercises both edit/freeze lock orderings against real local PostgreSQL. It is included in `verify`; run database suites serially. Test-only cleanup uses trusted local access for exact synthetic fixtures, never hosted data.

See [the course foundation decision](docs/decisions/0003-course-data-foundation.md) for the original foundation scope, and the [trusted importer decision](docs/decisions/0014-trusted-course-importer.md) for the implemented parser and command.

## Implementation records

- [Live implementation roadmap](docs/roadmap.md)
- [Database schema guide and ER diagrams](docs/database-schema-guide.md)
- [Coding standards](docs/coding-standards.md)
- [Accepted specifications](docs/specifications/README.md)
- [Section scope and decisions](docs/decisions/0001-backend-identity-slice.md)
- [Build log](BUILD_LOG.md)

Work is tested, reviewed and committed in sections. Publishing changes to origin and deploying remain separate actions.

Resume and expanded milestone groups use independent authenticated RPCs; see the [section 10 usage guide](docs/verification/backend-10/README.md). They do not change lesson progress or completion.

Reading preferences and optional display names have authenticated save APIs; see the [section 11 guide](docs/verification/backend-11/README.md). Preferences use revision checks, and names preserve exact text up to 100 Unicode characters.

## Focused integration tests

Use `npm run test:integration -- backend/tests/integration/account-settings.test.ts` to run one integration file. The runner accepts file filters and optional `--coverage`; without filters it runs all integration tests, and `npm run test:coverage` retains full application/unit/integration coverage.

Fixture SQL uses `backend/tests/helpers/local-database.ts`. The runner discovers local container configuration once; each SQL call still opens a fresh PostgreSQL session, preserving role, temporary-object and unfinished-transaction isolation. Do not replace this helper with a shared mutable session or run integration files in parallel: existing fixtures modify singleton issuer/owner state. The standalone `scripts/local-db.mjs` remains available for trusted local operations.

The standalone PostgreSQL verification runner batches migrations within each upgrade checkpoint and reconnects between migrations. This reduces container startup overhead while keeping fresh sessions, autocommit, first-error termination and all retained-data checkpoints. Local full verification measured 134.95 seconds with services running and the PostgreSQL image cached; cold starts and other machines may differ.

## Workspace read contract

Authenticated learners can read an exact workspace snapshot before saving. See [backend section 12](docs/verification/backend-12/README.md) for virtual defaults, durable edition pins, errors and commands, and the [remaining read-contract audit](docs/backend-read-audit.md) for the read gaps, now delivered alongside screens under the study-first roadmap.

## Current delivery priority

BuildTrail is prioritizing a reusable course-import-to-study flow: a trusted command imports a supported course bundle, a shared reader provides course selection and lesson navigation, existing backend saves support study/resume, and the app is deployed for use. A full upload/admin UI and advanced platform workflows follow later. Lesson count does not define development milestones: representative lessons test the platform, and the full course is imported through the same path once converted and validated. Content preparation is estimated separately. See the [roadmap](docs/roadmap.md) and [study-first decision](docs/decisions/0013-study-first-delivery.md). The agreed sequence is import courses, read/navigate, save/resume, then hosted use; timing remains unresolved. The reusable importer is implemented. The original course is converted and imported; frontend setup is implemented. Next: the reader theme and app shell, followed by study screens.

## Course importer

Validate a supported course directory with `npm run course:import -- path/to/course`. Publication is explicit and preserves existing editions. See the [trusted importer guide](docs/decisions/0014-trusted-course-importer.md) for local import commands, update/retry behavior, storage and limitations. Course conversion and the study reader remain separate work.

## Local documentation preview

Run `npm run dev:docs` and open http://127.0.0.1:5174/docs. This separate Fumadocs preview needs no database or API server. Saving one of the selected repository guides refreshes its generated page while the dev server runs. Do not edit `docs-site/.generated`: those disposable copies are recreated from the original Markdown.

`npm run build:docs` typechecks and prerenders the selected pages into `dist/docs/client`. Nothing is deployed by either command. Search runs in your browser over the selected guides; no search service or API server is needed. The page selection is maintained in `scripts/docs-content.mjs`; links to other selected guides stay inside the site, and other repository files open on GitHub. Frozen specifications remain unchanged.

Use the Search button or Ctrl+K (⌘K on macOS) to find guide text and jump to a matching heading. `npm run test:docs` builds the static site and verifies search plus internal page/anchor links; CI runs this without starting the database.
