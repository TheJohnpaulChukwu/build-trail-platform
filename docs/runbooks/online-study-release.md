# First online study release

Deployment automation is planned separately in the [CI/CD implementation plan](ci-cd-plan.md). Current production releases are manual; merging to main does not deploy automatically.

Status: owner approved the single-site destination and configuration; hosted setup is in progress, not production readiness. Vercel Hobby project `buildtrail-jworks` has been created under `jay-works1` (project ID `prj_ieQBe8xSuJTAvK8Vl4VoaK3MyHgM`), and `buildtrail-jworks.vercel.app` is assigned to Production. The initial production deployment now exists; see the live checkpoint below. Supabase Site URL and the exact `/auth/callback` redirect have been saved. User confirmed personal/non-commercial use, course/starter distribution rights, and that the existing Supabase project is for BuildTrail. User requires course imports without rebuilding the app. The separate release worktree started at `500c2d9` and was updated to merged lesson/progress commit `b7d0056`.

## Single hosted environment — owner-approved simplification

The owner chose one live environment for this personal project. No permanent staging Vercel project or Supabase project will be created. Keep the existing local database for normal development/testing and disposable standalone containers for destructive recovery checks.

| Purpose         | Destination                                                 | Configuration                                                                         |
| --------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Web/API         | Vercel JayWorks (`jay-works1`), project `buildtrail-jworks` | Hobby; Node 24; one API function; Portland `pdx1`; 60s ceiling; 10s upstream deadline |
| Data/Auth/files | Supabase JWorks, existing project `smkwzdegawcqaenxytcq`    | Free; existing us-west-2; private `course-assets` bucket                              |

The owner selected `https://buildtrail-jworks.vercel.app`. A browser check returned `DEPLOYMENT_NOT_FOUND`; this shows no serving deployment, not a reservation or guarantee of availability. Confirm the domain assignment in Vercel before publication. The earlier requested `buildtrail.vercel.app` serves another application. The production template now uses the chosen origin; its release commit still must be set before packaging. No domain purchase, paid upgrade, Git integration or automatic deployment is authorized. The owner subsequently explicitly approved this destination and configuration for deployment.

The dashboard inspection showed JayWorks Hobby with no Vercel projects. JWorks Free showed one project in us-west-2, database 27/500 MB, egress 0/5 GB, users 0/50,000 and files 0/1 GB. A later successful dashboard inspection showed the project healthy in us-west-2, no recorded migrations or backups, and no Storage buckets. OAuth/provider secret settings have not been inspected. No second project is planned.

## Free-tier budget checked 2026-11-29

| Service                             | Published allowance/restriction                                                                                                                                        | Release consequence                                                                                                                 |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Vercel Hobby                        | Personal/non-commercial; 100 GB fast transfer, 10 GB origin transfer, 1 million CDN requests and function invocations, 4 CPU-hours and 360 GB-hours provisioned memory | Suitable for an initial personal pilot, with quota checks; exhaustion can stop availability rather than authorize payment           |
| Supabase Free                       | Two active free projects; 500 MB database/project; 1 GB file storage; 50,000 MAU; 5 GB egress plus 5 GB cached egress                                                  | Use the existing project; preserve headroom for retained editions and learner work                                                  |
| Supabase Free availability/recovery | Low-activity projects can pause after seven days; off-site exports recommended                                                                                         | No always-on promise or included reliable recovery claim; choose backup ownership/destination/schedule                              |
| Vercel Node functions               | 250 MB uncompressed function size; 4.5 MB buffered response limit; streaming responses exempt                                                                          | Bundle one small API; enable response streaming and test a >4.5 MB starter ZIP on the actual hosted pilot before admitting learners |

Official sources: [Vercel Hobby](https://vercel.com/docs/plans/hobby), [function limits](https://vercel.com/docs/functions/limitations), [regions](https://vercel.com/docs/regions), [Supabase pricing](https://supabase.com/pricing), [pausing](https://supabase.com/docs/guides/platform/free-project-pausing), [backups](https://supabase.com/docs/guides/platform/backups). Dashboard figures are observations, not forecasts. Review usage at 70%, investigate at 80%; set alerts where available after approval. No analytics/session replay is added.

## Application package and environment

The current source layout, not obsolete frozen paths, governs deployment: `frontend/` builds to `dist/web`; backend runtime is `backend/src/runtime.ts`; HTTP entries live under `backend/api`. `npm run build:hosting -- hosting.json` builds the web/API and emits Vercel Build Output API v3 under ignored `.vercel/output`. One bundled Node function retains all handler routes, including unknown-API JSON 404s; API routing comes before static lookup and SPA deep-link fallback. Assets use immutable caching, HTML revalidates, application API responses retain no-store. Security headers include CSP, nosniff, frame denial and no-referrer. Inline styles remain allowed for the existing UI; inline scripts are not allowed.

The build command does not upload, link a Vercel project, provision or deploy. Use `hosting/*.example.json` only as reviewed templates. Set the exact commit in `release`, and verify the chosen application origin is assigned to the intended Vercel project. Browser build inputs are only `VITE_PUBLIC_SUPABASE_URL` and `VITE_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The latter must be an anon/publishable key, never an admin secret. Supply these in a protected operator environment before building. Manifest/project URLs must match the browser build.

The function configuration carries only public configuration: `APP_ENV`, `APP_ORIGIN`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `RELEASE`, `REQUEST_TIMEOUT_MS=10000`, `BUILDTRAIL_ASSETS_BUCKET=course-assets`. Never put OAuth secrets, database passwords or service-role/secret keys into Vercel runtime or Vite environment. Those belong solely in provider settings or trusted importer/backup tooling. Dynamic branch previews must not inherit production credentials or gain wildcard OAuth callbacks.

After explicit deployment approval, link only the intended Vercel project and inspect `.vercel/project.json` locally before any prebuilt upload. Deploy the reviewed artifact to that one project with `APP_ENV=production`. Complete online acceptance using synthetic accounts before admitting real learners. The official [Build Output primitives](https://vercel.com/docs/build-output-api/primitives) and [routing configuration](https://vercel.com/docs/build-output-api/configuration) define the generated artifact. Local packaging is not proof of Vercel execution or streaming behavior.

## Database and files

Apply the existing canonical/assembled migrations unchanged, verify issuer configuration before enabling signup, and install the reviewed private Storage bucket/policy. Ordinary requests keep public project credentials plus the verified caller token where needed. Never use an administrative key to bypass runtime access checks.

The trusted importer continues to validate supported directory bundles, preserve stable identities/edition pins, and publish through its existing transaction. Hosted mode uploads immutable files and verifies them before the database publication becomes visible. Upload failures must roll back database publication; orphan objects may remain and must not be deleted merely because a request timed out. Identical import replay verifies retained files. The operator retains the local immutable mirror and original accepted bundles for recovery. The private bucket's reads must match existing course asset readability; no anonymous/authenticated upload, overwrite or delete policy is added. API downloads retain size/hash validation and private/no-store response semantics. Course imports therefore require no app rebuild.

Before launch prove new import, identical retry, changed-content rejection, stale-active rejection, upload failure rollback, old-edition access, withdrawal denial, cross-course/path denial, corrupt/missing bytes and starter ZIP integrity using actual Storage. Existing local filesystem tests cannot substitute for this evidence. Image delivery beyond currently implemented reader features remains separately scoped.

## OAuth configuration

Production Supabase URL: `https://smkwzdegawcqaenxytcq.supabase.co`.

Production Google **Authorized redirect URI** and GitHub OAuth app **Authorization callback URL**, both exactly:

```text
https://smkwzdegawcqaenxytcq.supabase.co/auth/v1/callback
```

After the proposed application domain is reserved and approved, production Supabase **Site URL** is `https://buildtrail-jworks.vercel.app`; its exact **Redirect URLs** entry is:

```text
https://buildtrail-jworks.vercel.app/auth/callback
```

Use that application origin for Google's authorized JavaScript origin where required by the selected web-client setup, and the GitHub OAuth app homepage. The provider callback above is not the application callback. Do not enter the application's `/auth/callback` as Google's/GitHub's Supabase callback.

Use one Google web client and one GitHub OAuth app for this hosted project. No wildcard preview URLs. Owner enters client secrets directly into provider/Supabase secret fields; stop screen capture and avoid DOM reads while secret values are visible.

Configure trusted issuer `https://smkwzdegawcqaenxytcq.supabase.co/auth/v1` before signup. `scripts/hosting/configure-auth.sql` prepares the guarded operator transaction: reject an existing different issuer, insert the singleton only if absent, and provision existing Auth users in the same transaction. Pass the exact public issuer as psql variable `issuer`; use protected connection configuration, never a password-bearing command line. This hosted bootstrap has not yet been exercised against an approved hosted project. Do not run the local configuration command against hosted targets or match existing accounts by email. Ownership is explicitly assigned to a verified application UUID; first signup is never owner automatically.

Test both providers separately: successful sign-in, return to pinned lesson, reload/session restore, cancellation, denied/expired callback, sign-out and account isolation. Then test actual lesson start, completion/reopening and independent review flags across reloads. Real provider acceptance remains blocked until approved destinations, provider clients/secrets and test accounts exist. See [Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [GitHub setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-github), and [redirect allowlists](https://supabase.com/docs/guides/auth/redirect-urls).

## Recovery and release gates

Use [backup/restore](backup-restore.md). The disposable standalone PostgreSQL rehearsal is evidence only for the tested logical database/local-mirror procedure. Managed Auth identity recovery, private Storage upload/download recovery and a dependable encrypted off-provider schedule remain mandatory separate gates. No real learner data should be admitted before those gates pass. Owner must choose backup destination, scheduler, retention and recoverable key custody; daily with 7 daily/4 weekly points is a proposal, not a running service.

Online acceptance on the single hosted pilot must cover fresh migrations, ordinary/RLS access denials, both real OAuth providers, all available reader/download/study journeys, mobile/keyboard/zoom and automated accessibility, large streamed ZIPs, and database-plus-Storage recovery against an explicitly approved temporary disposable target. Never restore over the live database for a test. Record unavailable text editors/preferences/resume features honestly rather than claiming the complete roadmap is shipped. Support/privacy contact and real-device/screen-reader checks remain owner inputs where unavailable.

For application rollback, redeploy the prior reviewed artifact only if its schema remains compatible. Preserve current data and files. Course rollback is a separate reviewed active-version operation; existing learners retain their edition. Neither operation authorizes destructive restore of live production. Before any future migration/import take a verified recovery point and retain referenced old editions.

## Coordination and integration

The other chat's lesson/progress work merged as PR #28 (`b7d0056`) and is now included in this release branch. Re-run full verification and browser study journeys on the final combined commit; earlier `500c2d9` checks are baseline only. Keep the new private query account isolation and uncertain-save retry semantics. Do not change its original checkout or services.

The owner subsequently directed this chat to reuse the other chat's existing local database after its work merged. Normal verification now uses that running stack without a reset or restart. Restore/corruption rehearsals use disposable standalone containers with no host ports. The attempt to start a second full Supabase stack was stopped: Podman secret-file copying failed, and no speculative wrapper fix was retained.

For future parallel local work, `BUILDTRAIL_SUPABASE_WORKDIR` selects an explicit isolated configuration directory. SQL helpers derive the container name from that same config instead of assuming `supabase_db_build-trail-platform`. Copy current migrations/tests into that workdir, choose a unique project ID and unused loopback ports, and inspect bindings before testing. This option does not imply that a second full stack was successfully tested here. The real Storage integration test remains opt-in (`TEST_STORAGE_ENABLED=1`) and unrun because the existing baseline disables Storage; do not enable it or restart shared services merely to make a test pass.

Pending owner inputs: CLI authorization and provider credential entry; backup operator/location/scheduler/key recovery; support contact; test accounts/devices. No push, PR or merge is authorized for this release branch.

### Hosted setup checkpoint

Vercel project and domain assignment are verified in the dashboard. The automatically created `project-5nqbc.vercel.app` alias also remains assigned to the same project; it is not a second environment. No Git integration, paid option, deployment, hosted migration or course upload has been performed. Supabase Google and GitHub providers are both disabled pending their real client configuration. Official Vercel CLI 68.0.0 device authorization has been opened for the owner; credentials must remain in the local CLI credential store, never repository files or logs.

### Hosted database installation

The official CLI is authenticated and the release worktree is linked to the verified Vercel project. Production packaging succeeded with the real publishable Supabase key; no secret/admin key is included. Hosted database preflight found no application or migration tables. Supabase CLI dry-run then installation applied all 273 existing migrations; migration history was verified. Installed the reviewed issuer bootstrap and private course-assets bucket/policy; SQL verification reports 28 application tables, bucket public=false, and the exact approved issuer. Connections verified TLS using the official Supabase CA from the dashboard. No application source or canonical SQL changed.

The owner subsequently confirmed that the database password issue has been handled. That is an owner-reported resolution; the replacement credential was not inspected or retested in this checkpoint. Password entry is through an ignored local getpass helper, stored outside Git in an owner-only pgpass file. Never record its contents. Course import requires the separate Storage operator secret; real OAuth, hosted content/download acceptance and managed-provider recovery are still pending.

### Initial live deployment

Owner explicitly directed continuation while leaving password rotation unfinished. Deployed the reviewed prebuilt artifact (release `7f51218513cfa0bcefa64bd13bf5a49403b5dfa9`, subsequent commits are documentation only) to deployment `dpl_2qKn7GLEpZ5m6A8H97jFmGQQUdWA`. Verified https://buildtrail-jworks.vercel.app serves HTTP 200 and renders the empty catalogue; /api/v1/health returns 200 and the correct release, /api/v1/me returns 401, unknown API paths return JSON 404. CLI reports the original project-5nqbc alias as productionUrl, but the chosen canonical domain is independently verified serving this application. Both aliases currently point to the same deployment. No paid service, Git integration, push or merge. This is an initial deployed shell, not completed study-release acceptance: content import, real OAuth and hosted recovery/streaming checks remain pending.

## Hosted course publication verified

Published rate-limiter-python v1.2.0 using the existing trusted importer and private Supabase Storage, without rebuilding or redeploying the app. Course UUID 9e0e6113-fb20-490c-b6a1-55775e79316f; hosted version UUID f8968c77-decc-41c9-8f24-0a6fc5dbcbc9; 30 lessons. Browser verified the live catalogue, outline and complete lesson-one reader. Downloaded the real production starter ZIP: all 11 file SHA-256 values match the importer mirror and ZIP CRC verification passes. No browser warning/error logs observed in this guest journey. This is not yet proof of large ZIP streaming, authenticated progress, full accessibility or managed recovery. GitHub OAuth registration form prepared with exact homepage and Supabase callback; owner credential creation/entry is pending. Google remains pending.

## Real GitHub OAuth and progress verified

Owner created GitHub OAuth client and entered client ID/secret directly in Supabase. Live browser sign-in reached GitHub consent requesting only user:email; owner authorized. Callback returned to the same lesson and hosted course-version pin, with authenticated account UI and saved In progress state. Completion and Needs review were saved and both survived a full reload; lesson was then reopened and review cleared to restore initial progress state. This verifies one real GitHub account and session persistence, not two-account isolation or the full denial/expiry matrix. Google OAuth project form prepared (BuildTrail / buildtrail-jworks-auth, no billing account); exact project creation approval pending. No secrets recorded in source.

## Google project provisioning blocker

Owner approved the exact OAuth-only Google project BuildTrail / buildtrail-jworks-auth with no billing. Submitted creation; Google notification explicitly rejected it because the account Terms of Service have not been accepted. Project creation is not confirmed and must not be reported successful. Owner handoff requested for terms acceptance; no free trial, card or billing setup authorized. Resume by checking existing projects before retrying to avoid duplicates.

## Google project and branding configured

Owner accepted Google Cloud terms and separately accepted the API Services User Data Policy. Verified creation of the approved BuildTrail project (buildtrail-jworks-auth), then the console confirmed “OAuth configuration created!”. External audience and owner-approved support/developer email configured. Prepared web client with https://buildtrail-jworks.vercel.app as JavaScript origin and https://smkwzdegawcqaenxytcq.supabase.co/auth/v1/callback as redirect. Owner credential-creation handoff is pending; Google sign-in is not yet tested. No billing, trial or card setup. This supersedes the earlier project-provisioning blocker.

## Real Google OAuth verified

Owner created the Google web client and privately saved its credentials in Supabase. Live sign-in requested only email/profile; owner consent returned to lesson one with the original hosted course-version pin. Authenticated account controls and Saved / In progress were visible and survived a full page reload. GitHub sign-out also completed before the Google test. No credential values were read or committed. This verifies one real Google account, not the complete denial/expiry or two-account isolation matrix.

Google Audience currently shows External / Testing, with Publish app disabled pending Branding configuration. Basic identity-only requests are exempt from the test-user allowlist and seven-day authorization expiry per [Google audience guidance](https://support.google.com/cloud/answer/15549945?hl=en); observed successful login with an empty test-user list agrees with this exception. The consent screen currently shows the Supabase hostname rather than verified BuildTrail branding. Do not report Google branding as verified or publishing status as Production.

## Approved privacy notice published

Published the approved privacy notice at https://buildtrail-jworks.vercel.app/privacy, with footer and sign-in links. Deployment dpl_Am3jyqkiUPn83DeRcmgetTZPsaps serves release e72210271e260d73a1ca8928773410f147d937b6; live health confirms the release. Browser verified the live page and footer link. Google Branding confirmed “Branding changes saved!” for the canonical homepage, privacy URL and exact buildtrail-jworks.vercel.app authorized domain. No terms page, logo, Google verification claim, billing change, push or merge. Google branding verification and the other recorded release gates remain separate.
