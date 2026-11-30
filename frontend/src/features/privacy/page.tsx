import styles from "./privacy.module.css";
export function Component() {
  return (
    <article className={styles.page}>
      <title>Privacy · BuildTrail</title>
      <h1>Privacy at BuildTrail</h1>
      <p>Last updated: November 29, 2026</p>
      <p>
        BuildTrail is a personal, non-commercial project operated by Johnpaul
        Chukwu. It helps you learn by building projects and keeping track of
        your study progress. For privacy questions or requests, contact{" "}
        <a href="mailto:thejohnpaulchukwu@gmail.com">
          thejohnpaulchukwu@gmail.com
        </a>
        .
      </p>
      <h2>Reading without an account</h2>
      <p>
        You can read public lessons and download their starter files without
        signing in. Our hosting services still process the technical information
        needed to deliver and protect the site, such as your IP address, browser
        information and request details.
      </p>
      <h2>Information used when you sign in</h2>
      <p>
        BuildTrail uses Google or GitHub sign-in through Supabase. Depending on
        the provider, the sign-in service receives your account identifier,
        email address and basic profile information, such as your name and
        profile picture. It also maintains authentication sessions and sign-in
        records. BuildTrail does not receive your Google or GitHub password and
        does not request access to your Gmail messages, Google Drive files or
        GitHub repositories.
      </p>
      <p>
        BuildTrail assigns an internal account identifier to connect your
        sign-in with your saved work. Your study records include the courses and
        editions you start, lesson progress, completion and review flags,
        checklist answers, private notes, reflection answers, evidence text, and
        related activity and update times. Starting a lesson while signed in can
        automatically save an “in progress” record.
      </p>
      <p>
        If you contact us, we also receive the information you include in your
        message. Please do not send passwords or sign-in tokens.
      </p>
      <h2>Why this information is used</h2>
      <p>
        We use this information to sign you in, restore your session, save and
        retrieve your progress, answer support requests, investigate errors and
        protect accounts and the service from abuse. Your saved study progress
        is not published to other learners.
      </p>
      <p>
        BuildTrail does not sell your personal information, use it for targeted
        advertising, or add advertising trackers or session-replay tools to the
        learning site.
      </p>
      <h2>Hosting and service providers</h2>
      <p>
        Vercel hosts the website and API. Supabase provides authentication, the
        database and course-file storage. Google or GitHub handles your chosen
        sign-in. These services process information needed to provide their
        functions; authorized operators may access information for support,
        security and maintenance.
      </p>
      <p>
        Our database is hosted in the United States. Hosting, delivery and
        service-provider operations may process information in other countries
        as well. Information may also be disclosed where required by applicable
        law.
      </p>
      <p>
        For information about each provider’s own practices, see{" "}
        <a href="https://vercel.com/legal/privacy-notice">
          Vercel’s privacy notice
        </a>
        , <a href="https://supabase.com/privacy">Supabase’s privacy notice</a>,{" "}
        <a href="https://policies.google.com/privacy">
          Google’s privacy policy
        </a>
        , and{" "}
        <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">
          GitHub’s privacy statement
        </a>
        .
      </p>
      <h2>Storage on your device and technical logs</h2>
      <p>
        BuildTrail uses browser local storage to remember your sign-in session
        and light/dark theme. Temporary session storage remembers the lesson to
        return to after signing in. Signing out ends the local application
        session; clearing site data also removes locally stored settings.
        Neither action deletes your saved account or study records.
      </p>
      <p>
        Unsaved study drafts are kept in IndexedDB in this browser for recovery.
        Drafts are scoped to your account but are not encrypted on your device.
        A session expiry retains them for the same account; explicit sign-out
        asks you to save, download or discard pending drafts. Clearing site data
        removes these local recovery copies, including work not yet saved
        online.
      </p>
      <p>
        The API records technical details such as request identifiers, routes,
        response status and timing to help diagnose failures. Hosting and
        authentication providers also maintain operational and security logs.
        BuildTrail’s application request logger is designed not to record
        passwords, authentication tokens or study-record contents.
      </p>
      <h2>Retention and your choices</h2>
      <p>
        Account and study records remain stored until they are deleted; this
        release does not automatically delete inactive accounts. You can use
        public lessons without signing in, sign out on shared devices, or revoke
        BuildTrail’s access through your Google or GitHub account settings.
        Revoking provider access does not itself delete your BuildTrail study
        records.
      </p>
      <p>
        To request access to, correction of, or deletion of your information,
        email{" "}
        <a href="mailto:thejohnpaulchukwu@gmail.com">
          thejohnpaulchukwu@gmail.com
        </a>
        . We may need to verify control of your account before acting. There is
        currently no self-service account deletion button. Operational logs and
        any recovery copies may remain after active account records are deleted,
        subject to applicable retention requirements and recovery procedures. We
        will explain any remaining retention when handling your request.
      </p>
      <h2>Changes</h2>
      <p>
        We will update this notice when BuildTrail’s data practices change and
        show the date of the latest revision on this page.
      </p>
    </article>
  );
}
