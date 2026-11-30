import { useEffect, useState, useSyncExternalStore } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../auth/context.js";
import { acquireNote, downloadText, exportNotes } from "./note-registry.js";
import type { NoteCoordinator } from "./note-coordinator.js";
import styles from "./study.module.css";
type Props = {
  courseId: string;
  versionId: string;
  lessonId: string;
  kind?: "note" | "reflection" | "evidence";
  itemId?: string;
  label?: string;
};
export function LessonNotes(props: Props) {
  const auth = useAuth();
  const location = useLocation();
  if (auth.state.kind !== "authenticated")
    return (
      <p>
        <Link
          to={`/login?returnTo=${encodeURIComponent(location.pathname + location.search + location.hash)}`}
        >
          Sign in to keep private{" "}
          {props.kind === "reflection"
            ? "reflection answers"
            : props.kind === "evidence"
              ? "evidence"
              : "lesson notes"}
        </Link>
      </p>
    );
  return (
    <SignedInNote
      key={`${auth.state.account.userId}:${props.courseId}:${props.versionId}:${props.lessonId}:${props.kind ?? "note"}:${props.itemId ?? ""}`}
      {...props}
      accountId={auth.state.account.userId}
    />
  );
}
function SignedInNote({
  accountId,
  courseId,
  lessonId,
  versionId,
  kind = "note",
  itemId,
  label,
}: Props & { accountId: string }) {
  const { request } = useAuth();
  const [coordinator, setCoordinator] = useState<NoteCoordinator | null>(null);
  useEffect(() => {
    const entry = acquireNote(
      {
        environment: location.origin,
        accountId,
        courseId,
        lessonId,
        kind,
        ...(itemId ? { itemId } : {}),
      },
      versionId,
      request,
    );
    setCoordinator(entry.coordinator);
    return entry.release;
  }, [accountId, courseId, lessonId, versionId, kind, itemId, request]);
  if (!coordinator) return <p role="status">Loading notes…</p>;
  return <NoteEditor coordinator={coordinator} {...(label ? { label } : {})} />;
}
export function NoteEditor({
  coordinator,
  label = "Your notes",
}: {
  coordinator: NoteCoordinator;
  label?: string;
}) {
  const title =
    coordinator.scope.kind === "reflection"
      ? "Private reflection"
      : coordinator.scope.kind === "evidence"
        ? "Private lesson evidence"
        : "Private lesson notes";
  const state = useSyncExternalStore(
    coordinator.subscribe,
    coordinator.getSnapshot,
  );
  const [, tick] = useState(0);
  const [downloadError, setDownloadError] = useState("");
  useEffect(() => {
    const refresh = () => void coordinator.refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [coordinator]);
  useEffect(() => {
    if (!state.retryAt) return;
    const timer = setTimeout(
      () => tick((n) => n + 1),
      Math.max(0, state.retryAt - Date.now()) + 1,
    );
    return () => clearTimeout(timer);
  }, [state.retryAt]);
  const unavailable = ["loading", "unavailable"].includes(state.phase);
  return (
    <section className={styles.panel} aria-label={title}>
      <h2>{title}</h2>
      <label>
        {label}
        <textarea
          rows={8}
          value={state.text}
          disabled={unavailable}
          onChange={(e) => coordinator.edit(e.target.value)}
        />
      </label>
      <p role="status">
        {state.phase === "ready"
          ? "Saved"
          : state.phase === "saving"
            ? "Saving…"
            : state.phase === "dirty"
              ? "Unsaved changes"
              : state.phase === "loading"
                ? "Loading saved notes…"
                : state.message}
      </p>
      {state.message && ["dirty", "saving"].includes(state.phase) && (
        <p role="alert">{state.message}</p>
      )}
      {state.localFailure && (
        <p role="alert">
          Browser draft storage failed. Keep this page open and download a copy;
          your text is still in memory.
        </p>
      )}
      {downloadError && <p role="alert">{downloadError}</p>}
      <div className={styles.actions}>
        <button
          disabled={
            unavailable ||
            state.phase === "saving" ||
            state.phase === "conflict" ||
            Date.now() < state.retryAt
          }
          onClick={() => void coordinator.flush()}
        >
          {state.phase === "error" ? "Retry note save" : "Save now"}
        </button>
        <button onClick={() => downloadText(state.text, "buildtrail-note.txt")}>
          Download local copy
        </button>
        {state.localFailure && (
          <button
            onClick={() =>
              void exportNotes(coordinator.scope.accountId).catch(() =>
                setDownloadError(
                  "Stored drafts could not be downloaded. Use Download local copy for the text visible here.",
                ),
              )
            }
          >
            Download stored drafts
          </button>
        )}
        {state.phase === "unavailable" && (
          <button onClick={() => void coordinator.refresh()}>
            Retry notes
          </button>
        )}
      </div>
      {state.phase === "conflict" && (
        <div className={styles.conflict}>
          <h3>Current saved copy</h3>
          <pre>{state.serverText || "(empty)"}</pre>
          <p>
            Your local copy remains in the editor above. Edit it to combine both
            copies, then choose explicitly.
          </p>
          <div className={styles.actions}>
            <button onClick={() => void coordinator.resolve(false)}>
              Keep saved copy
            </button>
            <button onClick={() => void coordinator.resolve(true)}>
              Save my edited copy
            </button>
          </div>
        </div>
      )}
      <p className={styles.help}>
        Only you can read this saved work. Unsaved drafts may remain in this
        browser for recovery; browser storage is not encrypted. Avoid leaving
        drafts on a shared device.
      </p>
    </section>
  );
}
