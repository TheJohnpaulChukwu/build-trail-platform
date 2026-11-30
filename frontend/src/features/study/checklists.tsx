import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { useAuth, type SessionRequest } from "../auth/context.js";
import {
  readChecklists,
  writeChecklist,
} from "../../infrastructure/http/checklists.js";
import { ProgressError } from "../../infrastructure/http/progress.js";
import type { SetChecklistCommand } from "../../../../shared/contracts/checklist-answers.js";
import type { ChecklistSnapshot } from "../../../../shared/contracts/progress-read.js";
import styles from "../progress/progress.module.css";
type Props = {
  courseId: string;
  versionId: string;
  lessonId: string;
  items: { itemId: string; label: string }[];
};
export function LessonChecklists(props: Props) {
  const auth = useAuth();
  const location = useLocation();
  if (!props.items.length) return null;
  if (auth.state.kind !== "authenticated")
    return (
      <section className={styles.panel} aria-label="Your checklist">
        <h2>Your checklist</h2>
        <ul>
          {props.items.map((i) => (
            <li key={i.itemId}>{i.label}</li>
          ))}
        </ul>
        <Link
          to={`/login?returnTo=${encodeURIComponent(location.pathname + location.search + location.hash)}`}
        >
          Sign in to save checklist answers
        </Link>
      </section>
    );
  return (
    <ChecklistControls
      key={`${auth.state.account.userId}:${props.courseId}:${props.versionId}:${props.lessonId}`}
      {...props}
      accountId={auth.state.account.userId}
      request={auth.request}
    />
  );
}
export function ChecklistControls({
  accountId,
  request,
  ...props
}: Props & { accountId: string; request: SessionRequest }) {
  const query = useQuery({
    queryKey: [
      "private",
      "/api/v1",
      accountId,
      "checklists",
      props.courseId,
      props.lessonId,
    ],
    queryFn: ({ signal }) =>
      readChecklists(
        request,
        accountId,
        { courseId: props.courseId, lessonId: props.lessonId },
        signal,
      ),
    retry: false,
  });
  return (
    <section className={styles.panel} aria-label="Your checklist">
      <h2>Your checklist</h2>
      {query.isPending ? (
        <p role="status">Loading checklist answers…</p>
      ) : query.isError ? (
        <div role="alert">
          <p>Checklist answers could not be loaded.</p>
          <button onClick={() => void query.refetch()}>Retry checklist</button>
        </div>
      ) : query.data.workspace.versionId !== props.versionId ? (
        <p>
          Your checklist belongs to a different saved edition. Open that edition
          to edit it.
        </p>
      ) : (
        props.items.map((item) => (
          <ChecklistItem
            key={item.itemId}
            {...props}
            item={item}
            accountId={accountId}
            request={request}
            snapshot={query.data}
            refresh={async () => {
              const result = await query.refetch();
              if (!result.isSuccess)
                throw new ProgressError("RETRYABLE_FAILURE");
            }}
          />
        ))
      )}
      <p>These answers do not change lesson completion.</p>
    </section>
  );
}
function ChecklistItem({
  accountId,
  request,
  courseId,
  lessonId,
  item,
  snapshot,
  refresh,
}: Props & {
  accountId: string;
  request: SessionRequest;
  item: Props["items"][number];
  snapshot: ChecklistSnapshot;
  refresh: () => Promise<void>;
}) {
  const answer = snapshot.answers.find((a) => a.itemId === item.itemId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ProgressError | null>(null);
  const [wait, setWait] = useState(false);
  const pending = useRef<SetChecklistCommand | null>(null);
  const flight = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      flight.current?.abort();
    },
    [],
  );
  useEffect(() => {
    if (!error?.retryAfterSeconds) return;
    setWait(true);
    const timer = setTimeout(
      () => setWait(false),
      error.retryAfterSeconds * 1000,
    );
    return () => clearTimeout(timer);
  }, [error]);
  async function send(command: SetChecklistCommand) {
    if (flight.current) return;
    const controller = new AbortController();
    flight.current = controller;
    pending.current = command;
    setBusy(true);
    setError(null);
    try {
      await writeChecklist(request, accountId, command, controller.signal);
      if (controller.signal.aborted) return;
      await refresh();
      if (controller.signal.aborted) return;
      pending.current = null;
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof ProgressError
            ? cause
            : new ProgressError("RETRYABLE_FAILURE"),
        );
    } finally {
      if (flight.current === controller) flight.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  async function reload() {
    setBusy(true);
    try {
      await refresh();
      pending.current = null;
      setError(null);
    } catch {
      setError(new ProgressError("RETRYABLE_FAILURE"));
    } finally {
      setBusy(false);
    }
  }
  const conflict =
    error && ["CONFLICT", "WORKSPACE_CHANGED"].includes(error.code);
  const retryable =
    error && ["RETRYABLE_FAILURE", "RATE_LIMITED"].includes(error.code);
  return (
    <div className={styles.row}>
      <label>
        <input
          type="checkbox"
          checked={answer?.checked ?? false}
          disabled={busy || !!error}
          onChange={(e) =>
            void send({
              schemaVersion: 1,
              mutationId: crypto.randomUUID(),
              courseId,
              lessonId,
              itemId: item.itemId,
              expectedWorkspaceEpoch: snapshot.workspace.workspaceEpoch,
              expectedRevision: answer?.revision ?? "0",
              checked: e.target.checked,
            })
          }
        />{" "}
        {item.label}
      </label>
      <span role="status">
        {busy ? " Saving…" : !error && answer ? " Saved" : ""}
      </span>
      {error && (
        <div role="alert">
          <p>
            {conflict
              ? "This answer changed elsewhere. Reload it before choosing again."
              : retryable
                ? "We could not confirm this answer. Your last saved value is shown."
                : "This answer cannot be saved. Reload or sign in again before retrying."}
          </p>
          {retryable && (
            <button
              disabled={busy || wait}
              onClick={() => pending.current && void send(pending.current)}
            >
              Retry answer
            </button>
          )}
          {conflict && (
            <button disabled={busy} onClick={() => void reload()}>
              Reload answer
            </button>
          )}
        </div>
      )}
    </div>
  );
}
