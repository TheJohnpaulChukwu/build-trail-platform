import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { ProgressControls } from "../src/features/progress/controls.js";
import type { SessionRequest } from "../src/features/auth/context.js";
afterEach(cleanup);
const courseId = "11111111-1111-4111-8111-111111111111",
  versionId = "22222222-2222-4222-8222-222222222222",
  lessonId = "33333333-3333-4333-8333-333333333333",
  userId = "44444444-4444-4444-8444-444444444444";
const workspace = {
  courseId,
  versionId,
  workspaceEpoch: "0",
  workspaceRevision: "1",
  navigationRevision: "0",
  lastLessonId: lessonId,
  lastSectionId: null,
  expandedMilestoneIds: [],
  lastActivityAt: null,
};
const progress = {
  lessonId,
  status: "in_progress",
  completedAt: null,
  completedVersionId: null,
  needsReview: false,
  revision: "1",
  updatedAt: "2026-11-29T12:00:00Z",
};
function fixture(
  options: {
    conflict?: boolean;
    failOnce?: boolean;
    pin?: string;
    completed?: boolean;
    cached?: boolean;
    rateLimit?: boolean;
  } = {},
) {
  let current = {
    ...progress,
    ...(options.completed
      ? {
          status: "completed",
          completedAt: progress.updatedAt,
          completedVersionId: versionId,
        }
      : {}),
  };
  const writes: { path: string; body: Record<string, unknown> }[] = [];
  let failed = false;
  const request: SessionRequest = vi.fn(async (_user, path, init) => {
    if (!init?.method)
      return new Response(
        JSON.stringify({
          workspace: { ...workspace, versionId: options.pin ?? versionId },
          progress: current,
        }),
      );
    const body = JSON.parse(String(init.body));
    writes.push({ path, body });
    if (options.rateLimit && path.endsWith("/status") && !failed) {
      failed = true;
      return new Response(
        JSON.stringify({
          ok: false,
          error: {
            code: "RATE_LIMITED",
            message: "Wait",
            requestId: userId,
            retryAfterSeconds: 1,
          },
        }),
        { status: 429 },
      );
    }
    if (options.failOnce && path.endsWith("/status") && !failed) {
      failed = true;
      throw Error("lost response");
    }
    if (options.conflict && path.endsWith("/status"))
      return new Response(
        JSON.stringify({
          ok: false,
          error: { code: "CONFLICT", message: "Conflict", requestId: userId },
        }),
        { status: 409 },
      );
    if (path.endsWith("/status"))
      current = {
        ...current,
        status: body.status,
        revision: "2",
        completedAt: body.status === "completed" ? progress.updatedAt : null,
        completedVersionId: body.status === "completed" ? versionId : null,
      };
    if (path.endsWith("/review"))
      current = { ...current, needsReview: body.needsReview, revision: "3" };
    const base = {
      courseId,
      versionId,
      workspaceEpoch: "0",
      workspaceRevision: "1",
      navigationRevision: "0",
      lastLessonId: lessonId,
      lastSectionId: null,
      expandedMilestoneIds: [],
    };
    return new Response(
      JSON.stringify({
        ok: true,
        mutationId: body.mutationId,
        requestId: userId,
        replayed: false,
        workspaceChanged: false,
        data: { ...base, ...current },
      }),
    );
  });
  const query = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  if (options.cached)
    query.setQueryData(
      ["private", "/api/v1", userId, "progress", courseId, lessonId],
      { workspace, progress: current },
    );
  render(
    <StrictMode>
      <QueryClientProvider client={query}>
        <MemoryRouter>
          <ProgressControls
            accountId={userId}
            request={request}
            courseId={courseId}
            versionId={versionId}
            lessonId={lessonId}
          />
        </MemoryRouter>
      </QueryClientProvider>
    </StrictMode>,
  );
  return { writes, request };
}
it("starts once per navigation intent and explicitly completes and reopens", async () => {
  const f = fixture();
  fireEvent.click(await screen.findByRole("button", { name: "Mark complete" }));
  await screen.findByText("Completed");
  fireEvent.click(screen.getByRole("button", { name: "Reopen lesson" }));
  await screen.findByText("In progress");
  const starts = f.writes.filter((x) => x.path.endsWith("/start"));
  expect(new Set(starts.map((x) => x.body.mutationId)).size).toBe(1);
  expect(
    f.writes
      .filter((x) => x.path.endsWith("/status"))
      .map((x) => x.body.status),
  ).toEqual(["completed", "in_progress"]);
});
it("retries the same frozen command after an uncertain save", async () => {
  const f = fixture({ failOnce: true });
  fireEvent.click(await screen.findByRole("button", { name: "Mark complete" }));
  fireEvent.click(await screen.findByRole("button", { name: "Retry save" }));
  await screen.findByText("Completed");
  const writes = f.writes.filter((x) => x.path.endsWith("/status"));
  expect(writes[1]?.body).toEqual(writes[0]?.body);
});
it("does not overwrite a conflict and requires refresh before a new action", async () => {
  const f = fixture({ conflict: true });
  fireEvent.click(await screen.findByRole("button", { name: "Mark complete" }));
  await screen.findByText(/changed elsewhere/);
  expect(screen.queryByRole("button", { name: "Retry save" })).toBeNull();
  expect(f.writes.filter((x) => x.path.endsWith("/status"))).toHaveLength(1);
  fireEvent.click(
    screen.getByRole("button", { name: "Reload saved progress" }),
  );
  await screen.findByRole("button", { name: "Mark complete" });
});
it("keeps completion when starting and changes review independently", async () => {
  const f = fixture({ completed: true });
  fireEvent.click(
    await screen.findByRole("checkbox", { name: "Needs review" }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("checkbox", { name: "Needs review" }),
    ).toHaveProperty("checked", true),
  );
  expect(screen.getByText("Completed")).toBeTruthy();
  expect(f.writes.at(-1)?.body).not.toHaveProperty("status");
});
it("refuses saving while browsing a different edition", async () => {
  const f = fixture({ pin: userId });
  await screen.findByText(/saved edition is different/);
  expect(f.writes).toHaveLength(0);
  expect(screen.queryByRole("button", { name: "Mark complete" })).toBeNull();
});

it("rejects cross-course reads and mismatched mutation acknowledgements", async () => {
  const { readProgress, writeProgress } =
    await import("../src/infrastructure/http/progress.js");
  const request: SessionRequest = async () =>
    new Response(
      JSON.stringify({
        workspace: { ...workspace, courseId: userId },
        progress,
      }),
    );
  await expect(
    readProgress(
      request,
      userId,
      { courseId, lessonId },
      new AbortController().signal,
    ),
  ).rejects.toThrow();
  const intent = {
    operation: "start" as const,
    command: {
      schemaVersion: 1 as const,
      mutationId: userId,
      courseId,
      versionId,
      lessonId,
      expectedWorkspaceEpoch: "0",
    },
  };
  const base = {
    courseId,
    versionId,
    workspaceEpoch: "0",
    workspaceRevision: "1",
    navigationRevision: "0",
    lastLessonId: lessonId,
    lastSectionId: null,
    expandedMilestoneIds: [],
  };
  const wrong: SessionRequest = async () =>
    new Response(
      JSON.stringify({
        ok: true,
        mutationId: lessonId,
        requestId: userId,
        replayed: false,
        workspaceChanged: false,
        data: { ...base, ...progress },
      }),
    );
  await expect(
    writeProgress(wrong, userId, intent, new AbortController().signal),
  ).rejects.toThrow();
});
it("does not initialize a failed private read as empty progress or start a lesson", async () => {
  const request: SessionRequest = vi.fn(
    async () => new Response("unavailable", { status: 503 }),
  );
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <ProgressControls
          accountId={userId}
          request={request}
          courseId={courseId}
          lessonId={lessonId}
          versionId={versionId}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText(/Saved progress is unavailable/);
  expect(screen.queryByRole("button", { name: "Mark complete" })).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});

it("reuses the start mutation ID when StrictMode mounts a cached lesson", async () => {
  const f = fixture({ cached: true });
  await screen.findByRole("button", { name: "Mark complete" });
  const starts = f.writes.filter((x) => x.path.endsWith("/start"));
  expect(starts.length).toBeGreaterThan(0);
  expect(new Set(starts.map((x) => x.body.mutationId)).size).toBe(1);
});
it("honors the server retry delay and keeps the original command", async () => {
  const f = fixture({ rateLimit: true });
  fireEvent.click(await screen.findByRole("button", { name: "Mark complete" }));
  const retry = await screen.findByRole("button", { name: "Retry save" });
  expect(retry).toHaveProperty("disabled", true);
  await waitFor(() => expect(retry).toHaveProperty("disabled", false), {
    timeout: 2000,
  });
  fireEvent.click(retry);
  await screen.findByText("Completed");
  const writes = f.writes.filter((x) => x.path.endsWith("/status"));
  expect(writes[1]?.body).toEqual(writes[0]?.body);
});
