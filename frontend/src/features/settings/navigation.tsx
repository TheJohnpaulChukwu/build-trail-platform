import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth, type SessionRequest } from "../auth/context.js";
import {
  readWorkspace,
  writeNavigation,
  type NavigationIntent,
} from "../../infrastructure/http/settings.js";
import { ProgressError } from "../../infrastructure/http/progress.js";
type Milestone = { milestoneId: string; title: string };
type Props = {
  courseId: string;
  versionId: string;
  milestones: Milestone[];
  children: (id: string) => ReactNode;
};
export function CourseOutline(props: Props) {
  const auth = useAuth();
  return auth.state.kind === "authenticated" ? (
    <SavedOutline
      key={`${auth.state.account.userId}:${props.courseId}:${props.versionId}`}
      {...props}
      accountId={auth.state.account.userId}
      request={auth.request}
    />
  ) : (
    <>
      {props.milestones.map((m) => (
        <details open key={m.milestoneId}>
          <summary>{m.title}</summary>
          {props.children(m.milestoneId)}
        </details>
      ))}
    </>
  );
}
/** Expansion is an explicit, revision-checked preference; uncertain retries keep the original command. */
export function SavedOutline({
  accountId,
  request,
  courseId,
  versionId,
  milestones,
  children,
}: Props & { accountId: string; request: SessionRequest }) {
  const query = useQuery({
    queryKey: ["private", "/api/v1", accountId, "workspace", courseId],
    queryFn: ({ signal }) =>
      readWorkspace(request, accountId, courseId, signal),
    retry: false,
  });
  const [expanded, setExpanded] = useState<string[] | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<ProgressError | null>(null),
    [retryAt, setRetryAt] = useState(0),
    [, tick] = useState(0);
  const pending = useRef<NavigationIntent | null>(null),
    flight = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      flight.current?.abort();
    },
    [],
  );
  useEffect(() => {
    if (!retryAt) return;
    const timer = setTimeout(
      () => tick((n) => n + 1),
      Math.max(0, retryAt - Date.now()) + 1,
    );
    return () => clearTimeout(timer);
  }, [retryAt]);
  const baseRevision = useRef<string | null>(null);
  const correct = query.data?.versionId === versionId;
  const selected =
    expanded ??
    query.data?.expandedMilestoneIds ??
    milestones.map((m) => m.milestoneId);
  async function save() {
    if (!query.data || !correct || flight.current || Date.now() < retryAt)
      return;
    const controller = new AbortController();
    flight.current = controller;
    setBusy(true);
    setError(null);
    pending.current ??= {
      operation: "save_navigation",
      command: {
        schemaVersion: 1,
        mutationId: crypto.randomUUID(),
        courseId,
        versionId,
        expectedWorkspaceEpoch: query.data.workspaceEpoch,
        expectedNavigationRevision:
          baseRevision.current ?? query.data.navigationRevision,
        expandedMilestoneIds: selected,
      },
    };
    try {
      await writeNavigation(
        request,
        accountId,
        pending.current,
        controller.signal,
      );
      const result = await query.refetch();
      if (controller.signal.aborted) return;
      if (!result.isSuccess) throw new ProgressError("RETRYABLE_FAILURE");
      pending.current = null;
      baseRevision.current = null;
      setExpanded(null);
      setRetryAt(0);
    } catch (cause) {
      if (!controller.signal.aborted) {
        const failure =
          cause instanceof ProgressError
            ? cause
            : new ProgressError("RETRYABLE_FAILURE");
        setError(failure);
        setRetryAt(Date.now() + failure.retryAfterSeconds * 1000);
      }
    } finally {
      if (flight.current === controller) flight.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  const retryable =
    !!error && ["RETRYABLE_FAILURE", "RATE_LIMITED"].includes(error.code);
  return (
    <>
      {milestones.map((m) => (
        <details open={selected.includes(m.milestoneId)} key={m.milestoneId}>
          <summary
            onClick={(e) => {
              e.preventDefault();
              if (busy || error || query.isPending || query.isError || !correct)
                return;
              baseRevision.current ??= query.data!.navigationRevision;
              setExpanded(
                selected.includes(m.milestoneId)
                  ? selected.filter((id) => id !== m.milestoneId)
                  : [...selected, m.milestoneId],
              );
            }}
          >
            {m.title}
          </summary>
          {children(m.milestoneId)}
        </details>
      ))}
      <p role="status">
        {query.isPending
          ? "Loading saved outline…"
          : query.isError
            ? "Saved outline unavailable."
            : !correct
              ? "Outline saving is disabled for this edition preview."
              : busy
                ? "Saving outline…"
                : error
                  ? "Outline save was not confirmed. Reload before changing the selection."
                  : expanded
                    ? "Outline has unsaved changes."
                    : "Outline saved."}
      </p>
      {correct && (
        <button
          disabled={
            busy ||
            (!expanded && !retryable) ||
            Date.now() < retryAt ||
            (!!error && !retryable)
          }
          onClick={() => void save()}
        >
          {retryable ? "Retry outline save" : "Save outline"}
        </button>
      )}
      {(error || query.isError) && (
        <button
          disabled={busy}
          onClick={() => {
            void query.refetch().then((result) => {
              if (result.isSuccess) {
                pending.current = null;
                baseRevision.current = null;
                setExpanded(null);
                setError(null);
                setRetryAt(0);
              }
            });
          }}
        >
          Reload saved outline
        </button>
      )}
    </>
  );
}
/** Each section selection owns one idempotent intent; the next selection waits for its acknowledgement. */
export function ResumePosition({
  accountId,
  request,
  courseId,
  versionId,
  lessonId,
  sectionId,
  epoch,
  initialSectionId,
}: {
  accountId: string;
  request: SessionRequest;
  courseId: string;
  versionId: string;
  lessonId: string;
  sectionId: string | null;
  epoch: string;
  initialSectionId: string | null;
}) {
  const [saved, setSaved] = useState(initialSectionId),
    [error, setError] = useState<ProgressError | null>(null),
    [retryAt, setRetryAt] = useState(0),
    [busy, setBusy] = useState(false),
    [, tick] = useState(0);
  const pending = useRef<NavigationIntent | null>(null),
    flight = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      flight.current?.abort();
    },
    [],
  );
  useEffect(() => {
    if (!retryAt) return;
    const timer = setTimeout(
      () => tick((n) => n + 1),
      Math.max(0, retryAt - Date.now()) + 1,
    );
    return () => clearTimeout(timer);
  }, [retryAt]);
  async function send() {
    if (flight.current || Date.now() < retryAt) return;
    pending.current ??= {
      operation: "touch_resume",
      command: {
        schemaVersion: 1,
        mutationId: crypto.randomUUID(),
        courseId,
        versionId,
        lessonId,
        sectionId,
        expectedWorkspaceEpoch: epoch,
      },
    };
    const intent = pending.current;
    const controller = new AbortController();
    flight.current = controller;
    setBusy(true);
    try {
      await writeNavigation(request, accountId, intent, controller.signal);
      if (controller.signal.aborted) return;
      setSaved(
        intent.operation === "touch_resume" ? intent.command.sectionId : null,
      );
      pending.current = null;
      setError(null);
    } catch (cause) {
      if (!controller.signal.aborted) {
        const failure =
          cause instanceof ProgressError
            ? cause
            : new ProgressError("RETRYABLE_FAILURE");
        setError(failure);
        setRetryAt(Date.now() + failure.retryAfterSeconds * 1000);
      }
    } finally {
      if (flight.current === controller) flight.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  useEffect(() => {
    if (saved !== sectionId && !busy && !error) void send();
  }, [sectionId, saved, busy, error]);
  return error ? (
    <p role="alert">
      Your reading position could not be saved.{" "}
      {["RETRYABLE_FAILURE", "RATE_LIMITED"].includes(error.code) ? (
        <button
          disabled={busy || Date.now() < retryAt}
          onClick={() => void send()}
        >
          Retry reading position
        </button>
      ) : (
        "Reload this lesson before saving another position."
      )}
    </p>
  ) : busy ? (
    <p role="status">Saving reading position…</p>
  ) : null;
}
