# BuildTrail privacy notice — draft for owner review

Owner approved this wording. Published at https://buildtrail-jworks.vercel.app/privacy on November 29, 2026 (release e72210271e260d73a1ca8928773410f147d937b6). This file preserves the reviewed draft and operator notes; only the public notice is included in the website.

---

# Privacy at BuildTrail

BuildTrail is a personal, non-commercial project operated by Johnpaul Chukwu. It helps you learn by building projects and keeping track of your study progress. For privacy questions or requests, contact [thejohnpaulchukwu@gmail.com](mailto:thejohnpaulchukwu@gmail.com).

## Reading without an account

You can read public lessons and download their starter files without signing in. Our hosting services still process the technical information needed to deliver and protect the site, such as your IP address, browser information and request details.

## Information used when you sign in

BuildTrail uses Google or GitHub sign-in through Supabase. Depending on the provider, the sign-in service receives your account identifier, email address and basic profile information, such as your name and profile picture. It also maintains authentication sessions and sign-in records. BuildTrail does not receive your Google or GitHub password and does not request access to your Gmail messages, Google Drive files or GitHub repositories.

BuildTrail assigns an internal account identifier to connect your sign-in with your saved work. Your study records include the courses and editions you start, lesson progress, completion and review flags, and related activity and update times. Starting a lesson while signed in can automatically save an “in progress” record.

If you contact us, we also receive the information you include in your message. Please do not send passwords or sign-in tokens.

## Why this information is used

We use this information to sign you in, restore your session, save and retrieve your progress, answer support requests, investigate errors and protect accounts and the service from abuse. Your saved study progress is not published to other learners.

BuildTrail does not sell your personal information, use it for targeted advertising, or add advertising trackers or session-replay tools to the learning site.

## Hosting and service providers

Vercel hosts the website and API. Supabase provides authentication, the database and course-file storage. Google or GitHub handles your chosen sign-in. These services process information needed to provide their functions; authorized operators may access information for support, security and maintenance.

Our database is hosted in the United States. Hosting, delivery and service-provider operations may process information in other countries as well. Information may also be disclosed where required by applicable law.

For information about each provider’s own practices, see [Vercel’s privacy notice](https://vercel.com/legal/privacy-notice), [Supabase’s privacy notice](https://supabase.com/privacy), [Google’s privacy policy](https://policies.google.com/privacy), and [GitHub’s privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

## Storage on your device and technical logs

BuildTrail uses browser local storage to remember your sign-in session and light/dark theme. Temporary session storage remembers the lesson to return to after signing in. Signing out ends the local application session; clearing site data also removes locally stored settings. Neither action deletes your saved account or study records.

The API records technical details such as request identifiers, routes, response status and timing to help diagnose failures. Hosting and authentication providers also maintain operational and security logs. BuildTrail’s application request logger is designed not to record passwords, authentication tokens or study-record contents.

## Retention and your choices

Account and study records remain stored until they are deleted; this release does not automatically delete inactive accounts. You can use public lessons without signing in, sign out on shared devices, or revoke BuildTrail’s access through your Google or GitHub account settings. Revoking provider access does not itself delete your BuildTrail study records.

To request access to, correction of, or deletion of your information, email [thejohnpaulchukwu@gmail.com](mailto:thejohnpaulchukwu@gmail.com). We may need to verify control of your account before acting. There is currently no self-service account deletion button. Operational logs and any recovery copies may remain after active account records are deleted, subject to applicable retention requirements and recovery procedures. We will explain any remaining retention when handling your request.

## Changes

We will update this notice when BuildTrail’s data practices change and show the date of the latest revision on this page.

---

## Owner review and publication checklist — not public copy

- Confirm the operator name and the commitments about handling access/correction/deletion requests and no advertising/sale. The support address is already approved for public use.
- Retention wording deliberately describes the current lack of automatic account expiry. Do not replace it with a promised deletion deadline or backup expiry until that process exists and is tested. Log retention by provider, backup retention and deletion/non-resurrection handling still need an operational decision and verification before wider learner use.
- Scope is the deployed reader, OAuth, progress and review flags. Do not describe unfinished notes, reflection, evidence-upload, export or deletion UI as available. Revisit this notice when those features ship.
- Decide the intended learner audience, including any age restrictions, before public launch; no unapproved age threshold or parental-consent claim has been invented here.
- This is a factual draft, not a certification of privacy-law compliance. Any jurisdiction-specific obligations depend on the actual audience and operations.
- After wording approval, implement the public route and footer/sign-in links, verify readable keyboard/mobile presentation, then publish only with the owner's approval. Enter its real URL in Google branding only after it is reachable. A privacy page alone does not establish Google brand/domain verification.

### Evidence reviewed

Reviewed deployed release configuration and source: `docs/decisions/0002-portable-application-identity.md`, `docs/decisions/0020-learner-authentication.md`, `docs/decisions/0021-lesson-progress-ui.md`, `frontend/src/app/appearance.ts`, `frontend/src/features/auth/pages.tsx`, `frontend/src/infrastructure/auth/supabase.ts`, `backend/src/handler.ts`, and enrollment/progress schema. Real Google/GitHub consent scopes and save/reload tests are recorded in the release runbook. Provider privacy notices were consulted on 2026-11-29; their own-site practices must not be represented as BuildTrail's tracking configuration.
