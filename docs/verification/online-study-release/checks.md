# Release preparation checks

Candidate: release branch based on merged lesson/progress commit b7d0056. No remote changes or deployment.

- Full `npm run verify` exited 0 on the existing local Supabase stack, as directed by the owner. No database reset or service restart. Passed: 25 tooling tests, 259 unit tests, 77 frontend tests, 258 database assertions, core fresh/upgrade and concurrency checks, 451 combined backend tests. One real Storage test explicitly skipped because local Storage is disabled. Coverage gates passed: 97.06% statements, 93.42% branches, 99.52% functions, 97.76% lines. Format/lint/types/build passed.
- Actual Vercel packaging with synthetic public configuration succeeded. Bundled handler returned health 200, unknown API JSON 404 and unauthenticated account 401 on loopback. Streaming flag/size checked; importer secret variable absent. This does not prove hosted execution or large-response streaming.
- Disposable standalone backup/restore rehearsal rerun after integration: PASS, 17.0 seconds. See restore.md for exact scope; managed Auth/Storage recovery remains unverified.
- Browser checked real course edition 1.2.0: catalogue, overview, lesson, guest sign-in and return to pinned lesson/hash. Downloaded starter ZIP through the UI: all 11 files matched accepted local bytes by SHA-256.
- Bounded accessibility checks: skip link focuses main; English language, one H1/main, labelled controls, keyboard Hint and visible focus, large-text Build view, mobile navigation collapse, no page-wide overflow at 320px/390px, light/dark screenshots inspected. Semantic contrast tests passed. Final checked browser flow had no console warnings/errors. Viewport/theme restored. Full automated audit, 200% zoom, screen reader and physical-device testing remain unverified; no WCAG certification claimed.

The browser harness uses public read-only APIs and a copied asset directory. Its process had exited, causing the course error/Retry state; restarting only this chat's own harness restored access. Original development services were untouched. Shared test fixtures can temporarily appear during the suite; final browser checks followed cleanup.

Online gates: actual Storage upload/replay/denials; hosted bootstrap SQL; real Google and GitHub OAuth; authenticated browser save/reload; Vercel routes/headers and streamed ZIP above 4.5 MB; managed database/Auth/Storage restore; encrypted off-provider retention/scheduler. Prepared tests are not passing evidence for these gates. Text editors and persisted preferences/resume UI remain roadmap work.

Self-review covered credentials, access/hash rules, publication ordering, generated hosting routes and recovery refusal checks. No independent review or production-ready claim. See the release runbook for exact proposed destinations and approval gates.
