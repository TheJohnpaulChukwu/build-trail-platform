import { ResumePosition } from "../settings/navigation.js";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { useAuth, type SessionRequest } from "../auth/context.js";
import {
  ProgressError,
  readProgress,
  writeProgress,
  type ProgressIntent,
} from "../../infrastructure/http/progress.js";
import styles from "./progress.module.css";
type Props = {
  courseId: string;
  versionId: string;
  lessonId: string;
  sectionId?: string | null;
};
export function LessonProgress(props: Props) {
  const auth = useAuth();
  const location = useLocation();
  if (auth.state.kind !== "authenticated")
    return (
      <p className={styles.notice}>
        <Link
          to={`/login?returnTo=${encodeURIComponent(location.pathname + location.search + location.hash)}`}
        >
          Sign in to save your progress
        </Link>
        . Public lessons are free to read.
      </p>
    );
  return (
    <ProgressControls
      key={`${auth.state.account.userId}:${props.courseId}:${props.lessonId}:${props.versionId}`}
      {...props}
      accountId={auth.state.account.userId}
      request={auth.request}
    />
  );
}
/** One navigation intent owns its start ID and one frozen edit at a time; only acknowledged values are displayed. */
export function ProgressControls({
  accountId,
  request,
  courseId,
  versionId,
  lessonId,
  sectionId = null,
}: Props & { accountId: string; request: SessionRequest }) {
  const client = useQueryClient();
  const location = useLocation();
  const key = ["private", "/api/v1", accountId, "progress", courseId, lessonId];
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      readProgress(request, accountId, { courseId, lessonId }, signal),
    retry: false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ProgressError | null>(null);
  const [ready, setReady] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const [clock, setClock] = useState(Date.now());
  const pending = useRef<ProgressIntent | null>(null);
  const start = useRef<ProgressIntent | null>(null);
  const started = useRef(false);
  const flight = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const snapshot = query.data;
  const available = !!snapshot;
  const correctEdition = snapshot?.workspace.versionId === versionId;
  async function send(intent: ProgressIntent) {
    if (flight.current) return;
    const controller = new AbortController();
    flight.current = controller;
    const current = generation.current;
    pending.current = intent;
    setSaving(true);
    setError(null);
    try {
      await writeProgress(request, accountId, intent, controller.signal);
      if (controller.signal.aborted || generation.current !== current) return;
      pending.current = null;
      started.current = true;
      // Receipts may describe an earlier committed state; always re-read current revisions.
      await client.invalidateQueries({ queryKey: key, exact: true });
      if (!controller.signal.aborted && generation.current === current)
        setReady(true);
    } catch (cause) {
      if (controller.signal.aborted || generation.current !== current) return;
      const failure =
        cause instanceof ProgressError
          ? cause
          : new ProgressError("RETRYABLE_FAILURE");
      setError(failure);
      setRetryAt(
        failure.retryAfterSeconds
          ? Date.now() + failure.retryAfterSeconds * 1000
          : 0,
      );
    } finally {
      if (flight.current === controller) flight.current = null;
      if (generation.current === current) setSaving(false);
    }
  }
  useEffect(() => {
    if (retryAt <= Date.now()) return;
    const timer = setTimeout(
      () => setClock(Date.now()),
      retryAt - Date.now() + 1,
    );
    return () => clearTimeout(timer);
  }, [retryAt]);
  useEffect(() => {
    if (!available || !correctEdition || started.current) return;
    start.current ??= {
      operation: "start",
      command: {
        schemaVersion: 1,
        mutationId: crypto.randomUUID(),
        courseId,
        versionId,
        lessonId,
        ...(sectionId ? { sectionId } : {}),
        expectedWorkspaceEpoch: snapshot!.workspace.workspaceEpoch,
      },
    };
    void send(start.current);
    return () => {
      generation.current++;
      flight.current?.abort();
      flight.current = null;
    };
    // Snapshot availability starts one navigation intent; revalidation must not repeat it.
  }, [available, correctEdition]);
  useEffect(
    () => () => {
      generation.current++;
      flight.current?.abort();
      flight.current = null;
    },
    [],
  );
  function edit(operation: "status" | "review", value: boolean) {
    if (!snapshot || flight.current || pending.current || !ready) return;
    const common = {
      schemaVersion: 1 as const,
      mutationId: crypto.randomUUID(),
      courseId,
      lessonId,
      expectedWorkspaceEpoch: snapshot.workspace.workspaceEpoch,
      expectedRevision: snapshot.progress?.revision ?? "0",
    };
    void send(
      operation === "status"
        ? {
            operation,
            command: {
              ...common,
              versionId,
              status: value ? "completed" : "in_progress",
            },
          }
        : { operation, command: { ...common, needsReview: value } },
    );
  }
  async function reload() {
    pending.current = null;
    setError(null);
    setReady(false);
    // A conflict is not retried with a fresh revision automatically. The learner chooses a new action after reading current state.
    started.current = true;
    const result = await query.refetch();
    if (result.isSuccess) setReady(true);
  }
  async function retryRead() {
    const result = await query.refetch();
    if (result.isSuccess && started.current) setReady(true);
  }
  if (query.isPending) return <p role="status">Loading saved progress…</p>;
  if (query.isError)
    return (
      <div className={styles.panel} role="alert">
        <p>Saved progress is unavailable. Your lesson remains readable.</p>
        <button onClick={() => void retryRead()}>Retry progress</button>
      </div>
    );
  if (!snapshot) return null;
  if (!correctEdition)
    return (
      <div className={styles.panel}>
        <p>
          Your saved edition is different. Progress controls are disabled for
          this preview.
        </p>
        <Link
          to={`${location.pathname}?version=${snapshot.workspace.versionId}${location.hash}`}
        >
          Open saved edition
        </Link>
      </div>
    );
  const blocked =
    error && ["CONFLICT", "WORKSPACE_CHANGED"].includes(error.code);
  const retryable =
    error && ["RETRYABLE_FAILURE", "RATE_LIMITED"].includes(error.code);
  const completed = snapshot.progress?.status === "completed";
  return (
    <section className={styles.panel} aria-label="Lesson progress">
      {ready && (
        <ResumePosition
          accountId={accountId}
          request={request}
          courseId={courseId}
          versionId={versionId}
          lessonId={lessonId}
          sectionId={sectionId}
          epoch={snapshot.workspace.workspaceEpoch}
          initialSectionId={snapshot.workspace.lastSectionId}
        />
      )}
      <div className={styles.row}>
        <strong>
          {completed
            ? "Completed"
            : snapshot.progress?.status === "in_progress"
              ? "In progress"
              : "Not started"}
        </strong>
        <span aria-live="polite">
          {saving ? "Saving…" : ready && !error ? "Saved" : ""}
        </span>
      </div>
      {completed && (
        <p>
          Completed{" "}
          <time dateTime={snapshot.progress!.completedAt!}>
            {new Date(snapshot.progress!.completedAt!).toLocaleDateString()}
          </time>{" "}
          ·{" "}
          {snapshot.progress?.completedVersionId === versionId
            ? "this edition"
            : "another edition"}
        </p>
      )}
      {ready && !error && (
        <div className={styles.row}>
          <button disabled={saving} onClick={() => edit("status", !completed)}>
            {completed ? "Reopen lesson" : "Mark complete"}
          </button>
          <label>
            <input
              type="checkbox"
              checked={snapshot.progress?.needsReview ?? false}
              disabled={saving}
              onChange={(e) => edit("review", e.target.checked)}
            />{" "}
            Needs review
          </label>
        </div>
      )}
      {error && (
        <div role="alert">
          <p>
            {blocked
              ? "Progress changed elsewhere. Reload saved progress before choosing your next action."
              : errorMessage(error.code)}
          </p>
          {retryable && (
            <button
              disabled={saving || clock < retryAt}
              onClick={() => pending.current && void send(pending.current)}
            >
              Retry save
            </button>
          )}
          {blocked && (
            <button disabled={saving} onClick={() => void reload()}>
              Reload saved progress
            </button>
          )}
        </div>
      )}
      <p className={styles.help}>
        Completion is your choice. Checklists and review flags do not gate it.
      </p>
    </section>
  );
}

function errorMessage(code: string): string {
  switch (code) {
    case "UNAUTHENTICATED":
      return "Your session expired. Sign in again before saving.";
    case "FORBIDDEN":
      return "This account cannot save progress.";
    case "QUOTA_EXCEEDED":
      return "Your study storage limit has been reached.";
    case "NOT_FOUND":
      return "This lesson is no longer available for saving.";
    case "RATE_LIMITED":
      return "Too many saves. Please wait before retrying.";
    case "INVALID_INPUT":
    case "IDEMPOTENCY_MISMATCH":
      return "This save could not be accepted. Reload the page to read your saved progress.";
    default:
      return "We could not confirm this save. Your last saved progress is shown.";
  }
}
