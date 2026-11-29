# Clear repository modules

The user approved separating frontend, backend, database, documentation and content before continuing the reader. This decision supersedes the directory layout in the frozen specifications; those snapshots remain unchanged.

## Structure and ownership

Keep one Git repository, root npm package, lockfile and installation. These modules are ordinary folders, not Git submodules, separate packages or services. Shared runtime contracts have their own folder so the browser need not import backend code.

| Previous path                                  | Current path                                      | Responsibility                                           |
| ---------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------- |
| `src/app`, `src/infrastructure`                | `frontend/src/app`, `frontend/src/infrastructure` | Browser application                                      |
| `index.html`, frontend build/test/type configs | `frontend/`                                       | Browser entry and tooling                                |
| `tests/frontend`                               | `frontend/tests`                                  | Browser tests                                            |
| `server`                                       | `backend/src`                                     | HTTP service, use cases and server adapters              |
| `api`                                          | `backend/api`                                     | API entry points                                         |
| Backend tests and fixtures in `tests`          | `backend/tests`                                   | Backend verification                                     |
| `src/contracts`                                | `shared/contracts`                                | Runtime contracts and generated database types           |
| `supabase`                                     | `database/supabase`                               | Provider config, generated migrations and pgTAP          |
| `database/migrations`, `database/tests`        | Unchanged                                         | Canonical SQL and provider-neutral database verification |
| `content`, `docs`, `scripts`                   | Unchanged                                         | Course bundles, documentation and root tooling           |

Browser and shared code cannot import backend/database modules, Node built-ins or pg. ESLint and tooling tests enforce this boundary. Relative imports remain explicit; no alias framework or package build graph is introduced.

## Commands and output

Run all commands from the repository root. Existing `dev`, `dev:api`, `build`, `preview`, test, import and database commands remain available. Frontend configs live under `frontend/`; backend configs live under `backend/`. The API compiler emits `dist/backend/src`, `dist/backend/api` and `dist/shared`. The browser build emits `dist/web`; only this directory may be served as static files. Hosting must explicitly wire the backend API before the SPA fallback; moving API entries does not configure a hosting provider.

Use `node scripts/supabase.mjs ...` or the npm database commands. The wrapper selects `database/` as the CLI workdir. The existing project ID stays `build-trail-platform`, so moving files does not create a different local project or require resetting the database. Canonical/generated migration bytes, schema, imported course and stored assets are preserved. Database type generation writes `shared/contracts/database.types.ts`.

Focused backend tests now use `npx vitest run --config backend/vitest.config.ts backend/tests/unit/server.test.ts` or `npm run test:integration -- backend/tests/integration/account-settings.test.ts`. Historical verification records retain the paths used at the time; this mapping applies when rerunning those commands today.

## Acceptance and verification

The layout checks require module entry points and reject the retired top-level source directories. Full verification must pass with the existing database, and frontend/API connectivity must work through the unchanged root commands. Migration assembly and generated type reproducibility remain required. See BUILD_LOG.md for actual results and self-review.
