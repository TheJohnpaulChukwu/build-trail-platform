import {
  writeProgress as browserWriteProgress,
  readProgress as browserReadProgress,
} from "../../../frontend/src/infrastructure/http/progress.js";
import { sql } from "../helpers/local-database.js";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { createApplicationHandler } from "../../src/composition.js";
import { loadServerConfig } from "../../src/config.js";

const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_ANON_KEY;
const adminKey = process.env.TEST_SUPABASE_SERVICE_KEY;
if (
  !url ||
  !key ||
  !adminKey ||
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname)
)
  throw new Error("Use the local integration runner");
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, adminKey, options);
const guest = createClient(url, key, options);
const course = "c5000000-0000-4000-8000-000000000001";
const withdrawn = "c5000000-0000-4000-8000-000000000002";
const published = "d5000000-0000-4000-8000-000000000001";
const retained = "d5000000-0000-4000-8000-000000000004";
const lesson = "e5000000-0000-4000-8000-000000000001";
type Learner = { client: SupabaseClient; appId: string; subject: string };
const users: Learner[] = [];
async function user(): Promise<Learner> {
  const email = `progress-${randomUUID()}@example.test`;
  const password = randomUUID();
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (created.error) throw created.error;
  const client = createClient(url!, key!, options);
  const signed = await client.auth.signInWithPassword({ email, password });
  if (signed.error) throw signed.error;
  const account = await client.rpc("account_context");
  if (account.error) throw account.error;
  const appId: unknown = account.data.account.userId;
  if (typeof appId !== "string" || !/^[0-9a-f-]{36}$/.test(appId))
    throw new Error("Invalid fixture application identity");
  const fixture = { client, appId, subject: created.data.user.id };
  users.push(fixture);
  return fixture;
}
function command(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    mutationId: randomUUID(),
    courseId: course,
    expectedWorkspaceEpoch: "0",
    versionId: published,
    lessonId: lesson,
    ...overrides,
  };
}
async function start(client: SupabaseClient, input: unknown = command()) {
  const result = await client.rpc("start_lesson", { command: input });
  expect(result.error).toBeNull();
  return result.data;
}
async function state(fixture: Learner) {
  return JSON.parse(
    await sql(`select jsonb_build_object(
    'enrollments', (select count(*) from public.enrollments where user_id='${fixture.appId}'),
    'progress', (select count(*) from public.lesson_progress where user_id='${fixture.appId}'),
    'enrollmentRows', (select coalesce(jsonb_agg(to_jsonb(e)), '[]'::jsonb) from public.enrollments e where user_id='${fixture.appId}'),
    'progressRows', (select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) from public.lesson_progress p where user_id='${fixture.appId}'),
    'receipts', (select count(*) from private.mutation_receipts where user_id='${fixture.appId}'),
    'quota', (select to_jsonb(q) - 'user_id' from private.user_quotas q where user_id='${fixture.appId}')
  )::text;`),
  );
}
function failure(result: unknown, code: string) {
  expect(result).toMatchObject({
    ok: false,
    error: { code, message: expect.any(String) },
  });
}
beforeAll(async () => {
  const seed = readFileSync(
    "database/supabase/tests/database/fixtures/content.inc",
    "utf8",
  )
    .replaceAll("1000000-", "5000000-")
    .replaceAll("fixture-course", "progress-fixture-course")
    .replaceAll("withdrawn-fixture", "progress-withdrawn-fixture")
    .replaceAll("former-fixture", "progress-former-fixture");
  await sql(`begin; ${seed} commit;`);
});
afterAll(async () => {
  const appIds = users.map((fixture) => `'${fixture.appId}'`).join(",");
  if (users.length > 0)
    await sql(
      `delete from private.platform_owner where user_id in (${appIds});`,
    );
  for (const fixture of users) {
    const result = await admin.auth.admin.deleteUser(fixture.subject);
    if (result.error && result.error.status !== 404) throw result.error;
  }
  // Retained application accounts are removed in one trusted cleanup transaction.
  if (users.length > 0)
    await sql(`delete from private.app_users where id in (${appIds});`);
  await sql(`begin; set local session_replication_role=replica;
    ${["milestone_versions", "lesson_versions", "item_versions", "reference_versions", "asset_versions", "search_documents", "lesson_routes", "item_identities", "lesson_identities", "course_routes", "course_versions"].map((table) => `delete from public.${table} where course_id in ('${course}','${withdrawn}');`).join("\n")}
    delete from public.courses where id in ('${course}','${withdrawn}'); commit;`);
});

async function edit(client: SupabaseClient, operation: string, input: unknown) {
  const response = await client.rpc(operation, { command: input });
  expect(response.error).toBeNull();
  return response.data;
}
function statusCommand(overrides: Record<string, unknown> = {}) {
  return command({ expectedRevision: "0", status: "completed", ...overrides });
}
function reviewCommand(overrides: Record<string, unknown> = {}) {
  const input: Record<string, unknown> = command({
    expectedRevision: "0",
    needsReview: true,
    ...overrides,
  });
  delete input.versionId;
  return input;
}
it("exposes both progress RPCs but denies anonymous callers", async () => {
  for (const operation of ["set_lesson_status", "set_review_flag"]) {
    const result = await guest.rpc(operation, { command: statusCommand() });
    expect(result.error?.code).toBe("42501");
  }
});
it("completes, flags and reverses a lesson without changing navigation or counting edits", async () => {
  const learner = await user();
  const completed = await edit(
    learner.client,
    "set_lesson_status",
    statusCommand(),
  );
  expect(completed).toMatchObject({
    ok: true,
    data: {
      status: "completed",
      completedVersionId: published,
      completedAt: expect.stringMatching(/Z$/),
      needsReview: false,
      revision: "1",
      workspaceRevision: "1",
    },
  });
  const flagged = await edit(
    learner.client,
    "set_review_flag",
    reviewCommand({ expectedRevision: "1" }),
  );
  expect(flagged.data).toMatchObject({
    status: "completed",
    completedAt: completed.data.completedAt,
    completedVersionId: published,
    needsReview: true,
    revision: "2",
    workspaceRevision: "2",
  });
  const reversed = await edit(
    learner.client,
    "set_lesson_status",
    statusCommand({ expectedRevision: "2", status: "not_started" }),
  );
  expect(reversed.data).toMatchObject({
    status: "not_started",
    completedAt: null,
    completedVersionId: null,
    needsReview: true,
    revision: "3",
    workspaceRevision: "3",
  });
  expect(await state(learner)).toMatchObject({
    enrollments: 1,
    progress: 1,
    receipts: 3,
    quota: { enrollment_count: 1, study_record_count: 1, text_bytes: 0 },
    enrollmentRows: [
      {
        last_lesson_id: null,
        last_section_id: null,
        last_activity_at: null,
        navigation_revision: 0,
      },
    ],
  });
});
it("creates absent review progress as not_started and keeps no-ops stable", async () => {
  const learner = await user();
  const initial = await edit(
    learner.client,
    "set_review_flag",
    reviewCommand({ needsReview: false }),
  );
  expect(initial).toMatchObject({
    ok: true,
    data: {
      status: "not_started",
      needsReview: false,
      revision: "1",
      workspaceRevision: "1",
    },
  });
  const noop = await edit(
    learner.client,
    "set_lesson_status",
    statusCommand({ status: "not_started", expectedRevision: "1" }),
  );
  expect(noop.data).toEqual(initial.data);
  const flagNoop = await edit(
    learner.client,
    "set_review_flag",
    reviewCommand({ needsReview: false, expectedRevision: "1" }),
  );
  expect(flagNoop.data).toEqual(initial.data);
  failure(
    await edit(
      learner.client,
      "set_review_flag",
      reviewCommand({ expectedRevision: "0" }),
    ),
    "CONFLICT",
  );
});
it("rejects stale epochs before revisions and replays original acknowledgements across operations", async () => {
  const learner = await user();
  const input = statusCommand();
  const initial = await edit(learner.client, "set_lesson_status", input);
  failure(
    await edit(
      learner.client,
      "set_review_flag",
      reviewCommand({ mutationId: input.mutationId }),
    ),
    "IDEMPOTENCY_MISMATCH",
  );
  failure(
    await start(learner.client, command({ mutationId: input.mutationId })),
    "IDEMPOTENCY_MISMATCH",
  );
  failure(
    await edit(learner.client, "set_lesson_status", {
      ...input,
      status: "in_progress",
    }),
    "IDEMPOTENCY_MISMATCH",
  );
  await sql(
    `update public.enrollments set workspace_epoch=1 where user_id='${learner.appId}';`,
  );
  failure(
    await edit(learner.client, "set_review_flag", reviewCommand()),
    "WORKSPACE_CHANGED",
  );
  const replay = await edit(learner.client, "set_lesson_status", input);
  expect(replay).toMatchObject({
    ...initial,
    requestId: expect.any(String),
    replayed: true,
    workspaceChanged: true,
    currentWorkspaceEpoch: "1",
  });
  expect(replay.requestId).not.toBe(initial.requestId);
});
it("serializes competing status/review edits and identical retries", async () => {
  const learner = await user();
  await start(learner.client);
  const results = await Promise.all([
    edit(
      learner.client,
      "set_lesson_status",
      statusCommand({ expectedRevision: "1" }),
    ),
    edit(
      learner.client,
      "set_review_flag",
      reviewCommand({ expectedRevision: "1" }),
    ),
  ]);
  expect(results.filter((result) => result.ok)).toHaveLength(1);
  failure(
    results.find((result) => !result.ok),
    "CONFLICT",
  );
  const input = reviewCommand({ expectedRevision: "2", needsReview: false });
  const retries = await Promise.all(
    Array.from({ length: 6 }, () =>
      edit(learner.client, "set_review_flag", input),
    ),
  );
  expect(
    retries.filter((result) => result.ok && !result.replayed),
  ).toHaveLength(1);
  expect(retries.filter((result) => result.ok && result.replayed)).toHaveLength(
    5,
  );
  expect((await state(learner)).quota.study_record_count).toBe(1);
});
it("preserves edition pins and permits retained edits after withdrawal but not completion", async () => {
  const learner = await user();
  await start(learner.client);
  await sql(
    `update public.courses set active_version_id='${retained}' where id='${course}';`,
  );
  try {
    failure(
      await edit(
        learner.client,
        "set_lesson_status",
        statusCommand({ versionId: retained, expectedRevision: "1" }),
      ),
      "NOT_FOUND",
    );
    const complete = await edit(
      learner.client,
      "set_lesson_status",
      statusCommand({ expectedRevision: "1" }),
    );
    expect(complete.data.completedVersionId).toBe(published);
    await sql(
      `update public.courses set visibility='withdrawn' where id='${course}';`,
    );
    expect(
      (
        await edit(
          learner.client,
          "set_review_flag",
          reviewCommand({ expectedRevision: "2" }),
        )
      ).ok,
    ).toBe(true);
    expect(
      (
        await edit(
          learner.client,
          "set_lesson_status",
          statusCommand({ status: "in_progress", expectedRevision: "3" }),
        )
      ).ok,
    ).toBe(true);
    failure(
      await edit(
        learner.client,
        "set_lesson_status",
        statusCommand({ expectedRevision: "4" }),
      ),
      "NOT_FOUND",
    );
    const newcomer = await user();
    failure(
      await edit(newcomer.client, "set_review_flag", reviewCommand()),
      "NOT_FOUND",
    );
  } finally {
    await sql(
      `update public.courses set visibility='listed',active_version_id='${published}' where id='${course}';`,
    );
  }
});
it("denies inactive/unlinked callers even on replay and isolates other learners", async () => {
  const learner = await user();
  const input = reviewCommand();
  await edit(learner.client, "set_review_flag", input);
  const other = await user();
  failure(
    await edit(
      other.client,
      "set_review_flag",
      reviewCommand({ expectedRevision: "1" }),
    ),
    "CONFLICT",
  );
  await sql(
    `update public.profiles set account_state='deleting' where user_id='${learner.appId}';`,
  );
  failure(await edit(learner.client, "set_review_flag", input), "FORBIDDEN");
  await sql(
    `update public.profiles set account_state='active' where user_id='${learner.appId}'; delete from private.auth_identities where user_id='${learner.appId}';`,
  );
  failure(
    await edit(learner.client, "set_review_flag", input),
    "UNAUTHENTICATED",
  );
});
it("validates both RPC commands without coercion or accepting extra fields", async () => {
  for (const [operation, make] of [
    ["set_lesson_status", statusCommand],
    ["set_review_flag", reviewCommand],
  ] as const) {
    const learner = await user();
    const before = await state(learner);
    for (const input of [
      null,
      [],
      {},
      make({ expectedRevision: 0 }),
      make({ expectedRevision: "01" }),
      make({ expectedRevision: "9223372036854775808" }),
      make({ expectedRevision: null }),
      make({ unexpected: true }),
      make({ userId: learner.appId }),
      make({ lessonId: lesson.toUpperCase() }),
      make({ expectedWorkspaceEpoch: "-1" }),
      make({ schemaVersion: "1" }),
    ])
      failure(await edit(learner.client, operation, input), "INVALID_INPUT");
    for (const field of Object.keys(make())) {
      const input: Record<string, unknown> = make();
      delete input[field];
      failure(await edit(learner.client, operation, input), "INVALID_INPUT");
    }
    expect(await state(learner)).toEqual(before);
  }
  const learner = await user();
  failure(
    await edit(
      learner.client,
      "set_lesson_status",
      statusCommand({ status: "done" }),
    ),
    "INVALID_INPUT",
  );
  failure(
    await edit(
      learner.client,
      "set_review_flag",
      reviewCommand({ needsReview: "true" }),
    ),
    "INVALID_INPUT",
  );
  failure(
    await edit(learner.client, "set_review_flag", {
      ...reviewCommand(),
      versionId: published,
    }),
    "INVALID_INPUT",
  );
});
it("enforces insertion limits but permits existing edits and safe no-ops at revision limits", async () => {
  for (const [column, limit] of [
    ["enrollment_count", 1000],
    ["study_record_count", 10000],
  ]) {
    const learner = await user();
    await sql(
      `update private.user_quotas set ${column}=${limit} where user_id='${learner.appId}';`,
    );
    const before = await state(learner);
    failure(
      await edit(learner.client, "set_review_flag", reviewCommand()),
      "QUOTA_EXCEEDED",
    );
    expect(await state(learner)).toEqual(before);
  }
  const learner = await user();
  await start(learner.client);
  await sql(
    `update private.user_quotas set study_record_count=10000,enrollment_count=1000 where user_id='${learner.appId}';`,
  );
  expect(
    (
      await edit(
        learner.client,
        "set_lesson_status",
        statusCommand({ expectedRevision: "1" }),
      )
    ).ok,
  ).toBe(true);
  await sql(`update public.enrollments set workspace_revision=9223372036854775807 where user_id='${learner.appId}';
    update public.lesson_progress set revision=9223372036854775807 where user_id='${learner.appId}';`);
  const before = await state(learner);
  failure(
    await edit(
      learner.client,
      "set_review_flag",
      reviewCommand({ expectedRevision: "9223372036854775807" }),
    ),
    "RETRYABLE_FAILURE",
  );
  expect(await state(learner)).toEqual(before);
  expect(
    (
      await edit(
        learner.client,
        "set_lesson_status",
        statusCommand({ expectedRevision: "9223372036854775807" }),
      )
    ).data.revision,
  ).toBe("9223372036854775807");
});
it("serves both endpoints through real HTTP, Auth and database", async () => {
  const learner = await user();
  const session = await learner.client.auth.getSession();
  const server = createServer(
    createApplicationHandler(
      loadServerConfig({
        APP_ENV: "test",
        SUPABASE_URL: url!,
        SUPABASE_PUBLISHABLE_KEY: key!,
        APP_ORIGIN: "http://localhost:5173",
        RELEASE: "test",
        REQUEST_TIMEOUT_MS: "10000",
      }),
      fetch,
      () => {},
    ),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No listener");
    for (const [route, input] of [
      ["status", statusCommand()],
      ["review", reviewCommand({ expectedRevision: "1" })],
    ] as const) {
      const response = await fetch(
        `http://127.0.0.1:${address.port}/api/v1/lessons/${route}`,
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${session.data.session!.access_token}`,
            "content-type": "application/json",
            "idempotency-key": String(input.mutationId),
          },
          body: JSON.stringify(input),
        },
      );
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toMatchObject({
        ok: true,
        requestId: response.headers.get("x-request-id"),
      });
    }
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

it("shares study/request budgets with starts and charges rejected attempts", async () => {
  const learner = await user();
  const input = statusCommand();
  expect((await edit(learner.client, "set_lesson_status", input)).ok).toBe(
    true,
  );
  // Freeze refill ahead of DB time to make the boundary deterministic.
  await sql(
    `update private.security_counters set tokens=0,updated_at=clock_timestamp()+interval '1 hour' where user_id='${learner.appId}' and action='study';`,
  );
  expect(
    (await edit(learner.client, "set_lesson_status", input)).replayed,
  ).toBe(true);
  failure(
    await edit(
      learner.client,
      "set_review_flag",
      reviewCommand({ expectedRevision: "1" }),
    ),
    "RATE_LIMITED",
  );
  failure(await start(learner.client), "RATE_LIMITED");
  await sql(
    `update private.security_counters set tokens=0,updated_at=clock_timestamp()+interval '1 hour' where user_id='${learner.appId}' and action='request';`,
  );
  failure(
    await edit(learner.client, "set_lesson_status", input),
    "RATE_LIMITED",
  );
  await sql(
    `update private.security_counters set tokens=10,updated_at=clock_timestamp()+interval '1 hour' where user_id='${learner.appId}';`,
  );
  failure(
    await edit(learner.client, "set_review_flag", reviewCommand()),
    "CONFLICT",
  );
  expect(
    await sql(
      `select string_agg(action||':'||tokens::integer,',' order by action) from private.security_counters where user_id='${learner.appId}';`,
    ),
  ).toBe("request:9,study:9");
});
it("rejects unknown, wrong-course and unpublished lesson references without partial writes", async () => {
  const learner = await user();
  const before = await state(learner);
  for (const overrides of [
    { lessonId: randomUUID() },
    { courseId: randomUUID() },
    { lessonId: "e5000000-0000-4000-8000-000000000002" },
    { lessonId: "e5000000-0000-4000-8000-000000000003" },
    { versionId: "d5000000-0000-4000-8000-000000000002" },
  ])
    failure(
      await edit(learner.client, "set_lesson_status", statusCommand(overrides)),
      "NOT_FOUND",
    );
  for (const lessonId of [
    randomUUID(),
    "e5000000-0000-4000-8000-000000000002",
    "e5000000-0000-4000-8000-000000000003",
  ])
    failure(
      await edit(
        learner.client,
        "set_review_flag",
        reviewCommand({ lessonId }),
      ),
      "NOT_FOUND",
    );
  expect(await state(learner)).toEqual(before);
});

it("reads private progress through HTTP with exact bigint revisions, reload persistence and account isolation", async () => {
  const learner = await user();
  const other = await user();
  const server = createServer(
    createApplicationHandler(
      loadServerConfig({
        APP_ENV: "test",
        SUPABASE_URL: url!,
        SUPABASE_PUBLISHABLE_KEY: key!,
        APP_ORIGIN: "http://localhost:5173",
        RELEASE: "test",
        REQUEST_TIMEOUT_MS: "5000",
      }),
      fetch,
      () => {},
    ),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw Error("No listener");
    const endpoint = `http://127.0.0.1:${address.port}/api/v1/lessons/progress?courseId=${course}&lessonId=${lesson}`;
    async function read(fixture: Learner, target = endpoint) {
      const session = await fixture.client.auth.getSession();
      return fetch(target, {
        headers: {
          Authorization: `Bearer ${session.data.session!.access_token}`,
        },
      });
    }
    const initial = await read(learner);
    expect(initial.status).toBe(200);
    expect(initial.headers.get("cache-control")).toBe("no-store");
    expect(await initial.json()).toMatchObject({
      workspace: { versionId: published, workspaceEpoch: "0" },
      progress: null,
    });
    const session = await learner.client.auth.getSession();
    const browserRequest = async (
      _accountId: string,
      path: string,
      init?: RequestInit,
    ) =>
      fetch(`http://127.0.0.1:${address.port}${path}`, {
        ...init,
        headers: {
          ...Object.fromEntries(new Headers(init?.headers)),
          Authorization: `Bearer ${session.data.session!.access_token}`,
        },
      });
    const completed = await browserWriteProgress(
      browserRequest,
      learner.appId,
      {
        operation: "status",
        command: {
          schemaVersion: 1,
          mutationId: randomUUID(),
          courseId: course,
          lessonId: lesson,
          versionId: published,
          expectedWorkspaceEpoch: "0",
          expectedRevision: "0",
          status: "completed",
        },
      },
      new AbortController().signal,
    );
    expect(completed.ok).toBe(true);
    const browserReload = await browserReadProgress(
      browserRequest,
      learner.appId,
      { courseId: course, lessonId: lesson },
      new AbortController().signal,
    );
    expect(browserReload.progress?.status).toBe("completed");

    const saved = await read(learner);
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({
      progress: {
        lessonId: lesson,
        status: "completed",
        revision: "1",
        completedVersionId: published,
      },
    });
    expect(await (await read(other)).json()).toMatchObject({ progress: null });
    await sql(
      `update public.lesson_progress set revision=9007199254740993 where user_id='${learner.appId}' and course_id='${course}' and lesson_id='${lesson}';`,
    );
    expect(await (await read(learner)).json()).toMatchObject({
      progress: { revision: "9007199254740993" },
    });
    expect((await read(learner, endpoint + "&courseId=" + course)).status).toBe(
      400,
    );
    expect(
      (await read(learner, endpoint + "&userId=" + other.appId)).status,
    ).toBe(400);
    expect(
      (
        await read(
          learner,
          endpoint.replace(course, "ffffffff-ffff-4fff-8fff-ffffffffffff"),
        )
      ).status,
    ).toBe(404);
    await sql(
      `update public.profiles set account_state='deleting' where user_id='${learner.appId}';`,
    );
    expect((await read(learner)).status).toBe(403);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

it("reads a private pinned course summary through browser transport", async () => {
  const { studyHttp } = await import("../helpers/study-http.js");
  const { readCourseProgress } =
    await import("../../../frontend/src/infrastructure/http/course-progress.js");
  const learner = await user(),
    other = await user();
  const http = await studyHttp(learner.client),
    second = await studyHttp(other.client);
  const signal = new AbortController().signal;
  try {
    expect(
      (await readCourseProgress(http.request, learner.appId, course, signal))
        .progress,
    ).toEqual([]);
    const saved = await learner.client.rpc("set_lesson_status", {
      command: command({ status: "completed", expectedRevision: "0" }),
    });
    expect(saved.data.ok).toBe(true);
    const snapshot = await readCourseProgress(
      http.request,
      learner.appId,
      course,
      signal,
    );
    expect(snapshot.workspace.versionId).toBe(published);
    expect(snapshot.progress).toMatchObject([
      { lessonId: lesson, status: "completed" },
    ]);
    expect(
      (await readCourseProgress(second.request, other.appId, course, signal))
        .progress,
    ).toEqual([]);
  } finally {
    await http.close();
    await second.close();
  }
});
