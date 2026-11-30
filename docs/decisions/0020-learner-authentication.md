# 0020 — Learner sign-in and verified sessions

Status: implemented foundation; real provider acceptance pending.

## Scope and boundary

The reader now offers Google/GitHub sign-in, a callback route, session restoration, an account control and local-session sign-out. Public lessons remain readable without a session. This is the first bounded slice of roadmap step 10; it does not save progress, notes or preferences yet.

A lazy-loaded Supabase adapter handles PKCE and SDK session storage/refresh. Feature identity comes from the existing same-origin `GET /api/v1/me`, which verifies the bearer and active portable application identity. Provider metadata and provider subject IDs do not grant application access. No administrative key, OAuth client secret, password screen or provider profile image is added to the browser.

The SDK persists its authentication session in browser local storage under a project-specific key. Session storage holds only a validated return path. Study records will be saved through existing application APIs to the database; browser authentication storage is not study storage. Callback parameters are removed from browser history before exchange; duplicate effects share one exchange. Return paths allow public course routes only, preserving edition query and section hash, including cancelled-flow retries. Errors never display raw SDK messages or credentials.

Account reads have a five-second deadline. Session changes abort previous reads, hide identity and cancel/remove query keys starting with `private`; public content caches remain. A late response cannot reinstall an old identity. Explicit sign-out clears private cache immediately and reports failure honestly with Retry. Future private queries must include the application account ID as well as the `private` prefix. Before adding editable work, implement draft retention on session expiry and explicit sign-out draft guards; clearing a query cache is not a draft policy.

## Local configuration

1. Run the existing local API and database setup from the README.
2. Copy `frontend/.env.example` to ignored `frontend/.env.local`.
3. Set `VITE_PUBLIC_SUPABASE_URL` and `VITE_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the local URL and anon/public key from `node scripts/supabase.mjs status`. Never use the service-role key or an OAuth client secret. Vite rejects recognizable administrative keys and invalid/partial auth configuration before building. All `VITE_PUBLIC_` values are public build inputs.
4. Start/restart `npm run dev`, then open `http://127.0.0.1:5173/login`.

Google and GitHub are disabled in the current local Auth configuration. The UI checks provider availability before redirecting and shows a recoverable message when disabled. To exercise real OAuth, configure the chosen provider's client credentials on the Auth server, register its Auth callback with that provider, and allow the exact application callback URL in Supabase. Do not put provider secrets in frontend environment files.

Local application callback allowlists are `http://127.0.0.1:5173/auth/callback` and `http://127.0.0.1:4173/auth/callback`; the site URL is port 5173. Existing containers need a normal stop/start to apply Auth configuration changes (no database reset). Hosted configuration must allow its exact HTTPS callback and use matching browser/backend projects. Preview OAuth also requires matching backend origin configuration; listing a redirect alone does not establish a deployment.

## Verification and remaining work

Frontend tests cover safe return paths, one-time callback exchange, cancellation/expiry/retry, verified identity, malformed/denied responses, stale-read isolation and sign-out failure. A real local integration fixture restores a synthetic session through the browser adapter, resolves its distinct application identity and clears stored authentication on sign-out. The fixture uses a disposable password identity solely to establish a real local session; it is not an OAuth end-to-end test.

Real Google/GitHub authorization, callback cancellation at the provider, token refresh/expiry and multiple-tab behavior need acceptance testing with configured providers. Future saved-work UI must add account-scoped requests, draft recovery and write conflict handling before claiming save/resume complete. No schema change or paid service is required by this slice.

SDK references: [PKCE flow](https://supabase.com/docs/guides/auth/sessions/pkce-flow), [OAuth sign-in](https://supabase.com/docs/reference/javascript/auth-signinwithoauth), [code exchange](https://supabase.com/docs/reference/javascript/auth-exchangecodeforsession), [session events](https://supabase.com/docs/reference/javascript/auth-onauthstatechange).
