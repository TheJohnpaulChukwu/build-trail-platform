import { afterEach, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { createApplicationHandler } from "../../src/composition.js";
import { loadServerConfig } from "../../src/config.js";
const servers: Server[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections();
    await new Promise<void>((r) => s.close(() => r()));
  }
});
it.each([
  "progress",
  "checklists",
  "checklist",
  "notes",
  "reflection",
  "evidence",
  "workspace",
  "summary",
])("recognizes private %s and refuses anonymous access", async (route) => {
  const s = createServer(
    createApplicationHandler(
      loadServerConfig({
        APP_ENV: "test",
        SUPABASE_URL: "http://127.0.0.1:54321",
        SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
        APP_ORIGIN: "http://localhost:5173",
        RELEASE: "test",
        REQUEST_TIMEOUT_MS: "1000",
      }),
      fetch,
      () => {},
    ),
  );
  servers.push(s);
  s.listen(0, "127.0.0.1");
  await once(s, "listening");
  const a = s.address();
  if (!a || typeof a === "string") throw Error("No server");
  const response = await fetch(
    `http://127.0.0.1:${a.port}/api/v1/lessons/${route}?courseId=cc000000-0000-4000-8000-000000000001&lessonId=ec000000-0000-4000-8000-000000000001`,
    { method: route === "checklist" ? "POST" : "GET" },
  );
  expect(response.status).toBe(401);
});

it("rejects malformed, failed, mismatched and racing provider reads", async () => {
  const { createProgressReadAccess } =
    await import("../../src/adapters/supabase/progress-read-access.js");
  const courseId = "11111111-1111-4111-8111-111111111111",
    lessonId = "22222222-2222-4222-8222-222222222222",
    versionId = "33333333-3333-4333-8333-333333333333";
  const workspace = {
    courseId,
    versionId,
    workspaceEpoch: "0",
    workspaceRevision: "1",
    navigationRevision: "0",
    lastLessonId: null,
    lastSectionId: null,
    expandedMilestoneIds: [],
    lastActivityAt: null,
  };
  for (const mode of [
    "ok",
    "auth",
    "workspace-denied",
    "workspace-missing",
    "workspace-failed",
    "wrong-course",
    "row-failed",
    "after-failed",
    "race",
    "wrong-lesson",
    "malformed",
    "throws",
    "aborted",
  ]) {
    let reads = 0;
    const fetcher: typeof fetch = async (input) => {
      const path = String(input);
      if (mode === "throws") throw Error("private provider detail");
      if (path.includes("/auth/v1/user"))
        return new Response(
          JSON.stringify(
            mode === "auth" ? { message: "Invalid" } : { id: lessonId },
          ),
          {
            status: mode === "auth" ? 401 : 200,
            headers: { "content-type": "application/json" },
          },
        );
      if (path.includes("/rpc/read_workspace")) {
        reads++;
        if (
          mode.startsWith("workspace-") ||
          (mode === "after-failed" && reads === 2)
        )
          return new Response(
            JSON.stringify({
              code:
                mode === "workspace-denied"
                  ? "42501"
                  : mode === "workspace-missing"
                    ? "P0002"
                    : "XX000",
            }),
            { status: 400 },
          );
        return new Response(
          JSON.stringify({
            ...workspace,
            courseId: mode === "wrong-course" ? versionId : courseId,
            workspaceRevision: mode === "race" && reads === 2 ? "2" : "1",
          }),
        );
      }
      if (mode === "row-failed")
        return new Response(JSON.stringify({ code: "XX000" }), { status: 400 });
      return new Response(
        JSON.stringify(
          mode === "wrong-lesson"
            ? [
                {
                  lessonId: versionId,
                  status: "in_progress",
                  completedAt: null,
                  completedVersionId: null,
                  needsReview: false,
                  revision: "1",
                  updatedAt: "2026-11-29T12:00:00Z",
                },
              ]
            : mode === "malformed"
              ? [{ revision: 9 }]
              : [],
        ),
      );
    };
    const abort = new AbortController();
    if (mode === "aborted") abort.abort();
    const access = createProgressReadAccess(
      {
        supabaseUrl: "http://127.0.0.1:54321",
        supabasePublishableKey: "sb_publishable_test",
      },
      fetcher,
    );
    const result = await access.read(
      "test-token",
      { courseId, lessonId },
      abort.signal,
    );
    expect(result.kind, mode).toBe(
      mode === "ok"
        ? "success"
        : mode === "auth"
          ? "unauthenticated"
          : mode === "workspace-denied"
            ? "forbidden"
            : mode === "workspace-missing"
              ? "not-found"
              : "unavailable",
    );
  }
});
