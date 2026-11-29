# Frontend setup

The user approved implementing only step 1 of the reader plan: frontend setup, routing, API wiring, build and tests. This does not include the visual theme, course-reading endpoints, catalogue, lesson reader, diagrams, authentication UI or saved work. The plain bootstrap screen is not a design proposal.

## Stack and boundaries

Use the existing specification's React/Vite, React Router data mode, TanStack Query and CSS Modules stack in the same npm package. Versions are pinned in package.json/package-lock.json and recorded in the engineering baseline. Compatibility was checked against [Vite requirements](https://vite.dev/guide/), [React Router data mode](https://reactrouter.com/7.18.7/start/data/installation), and [TanStack Query installation](https://tanstack.com/query/latest/docs/framework/react/installation).

`frontend/src/app` owns browser composition and routes; `frontend/src/infrastructure/http` owns the small health reader. Each API response is treated as unknown and validated. Health is a cancellable, five-second, relative same-origin request. A successful response proves API liveness only, not database or content readiness. Failed/malformed responses expose a retry action without leaking raw errors. The connection page exists only in development.

The browser gets no database or administrative credentials. There is no process.env injection. Only deliberately prefixed `VITE_PUBLIC_` variables can be exposed by Vite, and this bootstrap requires none. Backend environment variables remain server-owned. ESLint rejects server/API, Node built-in and pg imports from browser/shared source, including TSX; tooling tests prove the boundary. Future hosting must serve `/api` through the backend before applying SPA fallback.

The backend retains its NodeNext TypeScript configuration; browser code uses a separate strict Bundler/React-JSX configuration with DOM types. Following [decision 0016](0016-repository-modules.md), API compilation emits `dist/backend/src`, `dist/backend/api` and shared contracts under `dist/shared`. Vite writes only `dist/web`; deploy only that directory as static assets, never all of `dist` or the repository. No hosting rewrites are provisioned in this step.

## Local commands

After `npm ci` and existing local backend environment setup:

```sh
# Terminal 1: API and its existing .env configuration
npm run dev:api
# Terminal 2: browser app
npm run dev
```

Open `http://127.0.0.1:5173`. `/` redirects to `/courses`; unknown URLs provide a recovery link. `/connection` tests the actual API proxy. The fixed local API port is 3001; APP_ORIGIN should be `http://127.0.0.1:5173`. Both servers bind to loopback. Theme, font choice and learner screens are the next slices.

```sh
npm run test:frontend
npm run typecheck
npm run build
npm run preview
```

`build` compiles the API and browser separately. `preview` serves the built frontend at `http://127.0.0.1:4173`, with a local API proxy for smoke testing; it is not a production server. The development connection page is absent from this build. `verify` includes frontend tests alongside existing backend/database checks and builds both outputs. Backend and frontend test configurations are separate so browser mocks/DOM globals cannot change database test behavior.

## Verification boundary

The first frontend test run failed because the route module did not exist. Tests cover root redirect, direct unknown-route recovery, successful API validation, malformed responses with retry and HTTP failure. Browser inspection additionally checks real backend connectivity and direct URL reload. Existing database tests remain real local tests. Full results and any limitations are recorded in BUILD_LOG.md.
