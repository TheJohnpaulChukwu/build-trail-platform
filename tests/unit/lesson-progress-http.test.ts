import { createHandler } from "../../server/handler.js";
import { afterEach, expect, it } from "vitest";
import { createServer, request as httpRequest, type Server } from "node:http";
import { once } from "node:events";
import { createApplicationHandler } from "../../server/composition.js";
import { loadServerConfig } from "../../server/config.js";

const servers: Server[] = [];
afterEach(async () => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
it("recognizes the lesson status route and requires sign-in", async () => {
  const server = createServer(
    createApplicationHandler(
      loadServerConfig({
        APP_ENV: "test",
        SUPABASE_URL: "http://127.0.0.1:54321",
        SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
        APP_ORIGIN: "http://localhost:5173",
        RELEASE: "test",
        REQUEST_TIMEOUT_MS: "1000",
      }),
    ),
  );
  servers.push(server);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No listener");
  const response = await fetch(
    `http://127.0.0.1:${address.port}/api/v1/lessons/status`,
    { method: "POST" },
  );
  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({
    ok: false,
    error: { code: "UNAUTHENTICATED" },
  });
});

const command = {
  schemaVersion: 1,
  mutationId: "11111111-1111-4111-8111-111111111111",
  courseId: "22222222-2222-4222-8222-222222222222",
  versionId: "33333333-3333-4333-8333-333333333333",
  lessonId: "44444444-4444-4444-8444-444444444444",
  expectedWorkspaceEpoch: "0",
  expectedRevision: "0",
  status: "completed",
};
const success = {
  ok: true,
  mutationId: command.mutationId,
  requestId: command.mutationId,
  replayed: false,
  workspaceChanged: false,
  data: {
    courseId: command.courseId,
    versionId: command.versionId,
    lessonId: command.lessonId,
    workspaceEpoch: "0",
    workspaceRevision: "1",
    navigationRevision: "0",
    lastLessonId: command.lessonId,
    lastSectionId: null,
    expandedMilestoneIds: [],
    status: "in_progress",
    completedAt: null,
    completedVersionId: null,
    needsReview: false,
    revision: "1",
    updatedAt: "2026-11-28T12:00:00.000000Z",
  },
};
async function start(fetcher: typeof fetch, timeout = "1000") {
  const server = createServer(
    createApplicationHandler(
      loadServerConfig({
        APP_ENV: "test",
        SUPABASE_URL: "http://127.0.0.1:54321",
        SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
        APP_ORIGIN: "http://localhost:5173",
        RELEASE: "test",
        REQUEST_TIMEOUT_MS: timeout,
      }),
      fetcher,
      () => {},
    ),
  );
  servers.push(server);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No listener");
  return `http://127.0.0.1:${address.port}/api/v1/lessons/status`;
}
function upstream(
  payload: unknown = success,
  authStatus = 200,
  rpcStatus = 200,
): typeof fetch {
  return async (input, init) => {
    expect(new Headers(init?.headers).get("authorization")).toBe(
      "Bearer test-token",
    );
    expect(new Headers(init?.headers).get("apikey")).toBe(
      "sb_publishable_test",
    );
    if (String(input).endsWith("/auth/v1/user"))
      return Response.json(
        authStatus === 200
          ? { id: command.mutationId }
          : { message: "private upstream failure" },
        { status: authStatus },
      );
    expect(String(input)).toContain("/rest/v1/rpc/set_lesson_status");
    expect(JSON.parse(String(init?.body))).toEqual({ command });
    return Response.json(payload, { status: rpcStatus });
  };
}
function post(body: unknown = command): RequestInit {
  return {
    method: "POST",
    headers: {
      authorization: "Bearer test-token",
      "content-type": "application/json",
      "idempotency-key": command.mutationId,
    },
    body: JSON.stringify(body),
  };
}
it("returns validated acknowledgement with HTTP request ID and no cache", async () => {
  const response = await fetch(await start(upstream()), post());
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({
    ...success,
    requestId: response.headers.get("x-request-id"),
  });
});
it.each([
  ["UNAUTHENTICATED", 401],
  ["FORBIDDEN", 403],
  ["INVALID_INPUT", 400],
  ["NOT_FOUND", 404],
  ["WORKSPACE_CHANGED", 409],
  ["CONFLICT", 409],
  ["IDEMPOTENCY_MISMATCH", 409],
  ["QUOTA_EXCEEDED", 409],
  ["RATE_LIMITED", 429],
  ["RETRYABLE_FAILURE", 503],
])(
  "maps %s to HTTP %s without leaking upstream errors",
  async (code, status) => {
    const error = {
      code,
      message: "Request rejected",
      requestId: command.mutationId,
      ...(code === "RATE_LIMITED" ? { retryAfterSeconds: 2 } : {}),
    };
    const response = await fetch(
      await start(upstream({ ok: false, error })),
      post(),
    );
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({
      ok: false,
      error: { ...error, requestId: response.headers.get("x-request-id") },
    });
    if (code === "RATE_LIMITED")
      expect(response.headers.get("retry-after")).toBe("2");
  },
);
it.each([
  { ...command, unexpected: true },
  { ...command, status: "done" },
  { ...command, expectedRevision: "01" },
  { ...command, expectedRevision: null },
  { ...command, expectedWorkspaceEpoch: 0 },
  { ...command, expectedWorkspaceEpoch: "01" },
  { ...command, expectedWorkspaceEpoch: "9223372036854775808" },
  { ...command, sectionId: null },
  {
    ...command,
    mutationId: command.mutationId.toUpperCase().replace("1111", "AAAA"),
  },
])("rejects invalid command before upstream calls %j", async (body) => {
  const response = await fetch(
    await start(async () => {
      throw new Error("Must not call upstream");
    }),
    post(body),
  );
  expect(response.status).toBe(400);
});
it("requires the matching idempotency key and JSON content type", async () => {
  const url = await start(upstream());
  for (const headers of [
    { authorization: "Bearer test-token", "content-type": "application/json" },
    {
      authorization: "Bearer test-token",
      "content-type": "application/json",
      "idempotency-key": "wrong",
    },
    {
      authorization: "Bearer test-token",
      "content-type": "text/plain",
      "idempotency-key": command.mutationId,
    },
  ])
    expect((await fetch(url, { ...post(), headers })).status).toBe(400);
  const response = await fetch(url);
  expect(response.status).toBe(405);
  expect(response.headers.get("allow")).toBe("POST");
});
it.each(["{", "x".repeat(4097), new Uint8Array([0xff])])(
  "rejects malformed or excessive bodies",
  async (body) => {
    expect(
      (await fetch(await start(upstream()), { ...post(), body })).status,
    ).toBe(400);
  },
);
it.each([
  {},
  { ...success, mutationId: command.courseId },
  {
    ...success,
    data: { ...success.data, workspaceRevision: 9007199254740992 },
  },
  { ...success, data: { ...success.data, courseId: command.lessonId } },
  { ...success, data: { ...success.data, versionId: command.lessonId } },
  { ...success, data: { ...success.data, lessonId: command.courseId } },
])(
  "fails closed for invalid or unrelated provider results",
  async (payload) => {
    const response = await fetch(await start(upstream(payload)), post());
    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).not.toContain("private");
  },
);
it.each([
  [401, 401],
  [403, 401],
  [500, 503],
])("handles authentication upstream status %s", async (auth, expected) => {
  expect(
    (await fetch(await start(upstream(success, auth)), post())).status,
  ).toBe(expected);
});
it.each([
  ["42501", 403],
  ["internal", 503],
])("handles RPC transport error %s", async (code, expected) => {
  expect(
    (
      await fetch(
        await start(
          upstream({ code, message: "private SQL detail" }, 200, 403),
        ),
        post(),
      )
    ).status,
  ).toBe(expected);
});
it("bounds an upstream that stalls until cancellation", async () => {
  const fetcher: typeof fetch = async (_input, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener(
        "abort",
        () => reject(new Error("private network detail")),
        { once: true },
      );
    });
  expect((await fetch(await start(fetcher, "20"), post())).status).toBe(503);
});

it("bounds a slow upload without waiting for its end", async () => {
  const url = await start(upstream(), "20");
  const status = await new Promise<number | undefined>((resolve, reject) => {
    const request = httpRequest(
      url,
      {
        method: "POST",
        headers: {
          authorization: "Bearer test-token",
          "content-type": "application/json",
        },
      },
      (response) => {
        response.resume();
        resolve(response.statusCode);
      },
    );
    request.on("error", reject);
    request.write("{");
  });
  expect(status).toBe(400);
});
it("cancels RPC when the shared deadline expires after Auth succeeds", async () => {
  let rpcCalled = false;
  const fetcher: typeof fetch = async (input, init) => {
    if (String(input).endsWith("/auth/v1/user"))
      return Response.json({ id: command.mutationId });
    rpcCalled = true;
    return new Promise((_resolve, reject) => {
      init?.signal?.addEventListener(
        "abort",
        () => reject(new Error("private detail")),
        { once: true },
      );
    });
  };
  expect((await fetch(await start(fetcher, "20"), post())).status).toBe(503);
  expect(rpcCalled).toBe(true);
});

it("validates and routes review commands without accepting a version or status", async () => {
  const base: Record<string, unknown> = { ...command };
  delete base.versionId;
  delete base.status;
  const review = { ...base, needsReview: true };
  const fetcher: typeof fetch = async (input, init) => {
    if (String(input).endsWith("/auth/v1/user"))
      return Response.json({ id: command.mutationId });
    expect(String(input)).toContain("/rest/v1/rpc/set_review_flag");
    expect(JSON.parse(String(init?.body))).toEqual({ command: review });
    return Response.json({
      ...success,
      data: {
        ...success.data,
        status: "not_started",
        lastLessonId: null,
        needsReview: true,
      },
    });
  };
  const url = (await start(fetcher)).replace("/status", "/review");
  const response = await fetch(url, post(review));
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    ok: true,
    data: { status: "not_started", lastLessonId: null, needsReview: true },
  });
  for (const input of [
    { ...review, versionId: command.versionId },
    { ...review, status: "completed" },
    { ...review, needsReview: "true" },
  ])
    expect((await fetch(url, post(input))).status).toBe(400);
});

it("fails closed when the lesson adapter is unavailable", async () => {
  const server = createServer(
    createHandler(
      { release: "test", requestTimeoutMs: 1000 },
      { read: async () => ({ kind: "unavailable" }) },
      () => {},
    ),
  );
  servers.push(server);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No listener");
  const response = await fetch(
    `http://127.0.0.1:${address.port}/api/v1/lessons/status`,
    post(),
  );
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({
    ok: false,
    error: {
      code: "RETRYABLE_FAILURE",
      message: "Service temporarily unavailable",
      requestId: response.headers.get("x-request-id"),
    },
  });
});
