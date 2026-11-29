import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { createApplicationHandler } from "../../server/composition.js";
import { loadServerConfig } from "../../server/config.js";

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
const exec = promisify(execFile);
async function sql(input: string): Promise<string> {
  const process = exec("node", ["scripts/local-db.mjs"], { encoding: "utf8" });
  process.child.stdin?.end(input);
  return (await process).stdout.trim();
}
const course = "c4000000-0000-4000-8000-000000000001";
const withdrawn = "c4000000-0000-4000-8000-000000000002";
const published = "d4000000-0000-4000-8000-000000000001";
const draft = "d4000000-0000-4000-8000-000000000002";
const retained = "d4000000-0000-4000-8000-000000000004";
const lesson = "e4000000-0000-4000-8000-000000000001";
const section = "a4000000-0000-4000-8000-000000000001";
type Learner = { client: SupabaseClient; appId: string; subject: string };
const users: Learner[] = [];
async function user(): Promise<Learner> {
  const email = `start-lesson-${randomUUID()}@example.test`;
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
    "supabase/tests/database/fixtures/content.inc",
    "utf8",
  )
    .replaceAll("1000000-", "4000000-")
    .replaceAll("fixture-course", "start-lesson-fixture-course")
    .replaceAll("withdrawn-fixture", "start-lesson-withdrawn-fixture")
    .replaceAll("former-fixture", "start-lesson-former-fixture");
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

describe("start_lesson through real Supabase Auth and Data API", () => {
  it("exposes the RPC while denying anonymous callers", async () => {
    const result = await guest.rpc("start_lesson", { command: command() });
    expect(result.error?.code).toBe("42501");
  });
  it("atomically starts an active edition with application-owned progress and bounded metadata", async () => {
    const learner = await user();
    expect(learner.appId).not.toBe(learner.subject);
    const input = command({ sectionId: section });
    const result = await start(learner.client, input);
    expect(result).toMatchObject({
      ok: true,
      mutationId: input.mutationId,
      replayed: false,
      workspaceChanged: false,
      data: {
        courseId: course,
        versionId: published,
        lessonId: lesson,
        workspaceEpoch: "0",
        workspaceRevision: "1",
        navigationRevision: "0",
        lastLessonId: lesson,
        lastSectionId: section,
        expandedMilestoneIds: [],
        status: "in_progress",
        completedAt: null,
        completedVersionId: null,
        needsReview: false,
        revision: "1",
        updatedAt: expect.stringMatching(/Z$/),
      },
    });
    expect(await state(learner)).toMatchObject({
      enrollments: 1,
      progress: 1,
      receipts: 1,
      quota: { enrollment_count: 1, study_record_count: 1, text_bytes: 0 },
    });
    const progress = await learner.client
      .from("lesson_progress")
      .select("user_id,status,revision");
    expect(progress.error).toBeNull();
    expect(progress.data).toEqual([
      { user_id: learner.appId, status: "in_progress", revision: 1 },
    ]);
  });
  it("pins existing learners while new learners start the newly active edition", async () => {
    const existing = await user();
    expect((await start(existing.client)).ok).toBe(true);
    await sql(
      `update public.courses set active_version_id='${retained}' where id='${course}';`,
    );
    try {
      failure(
        await start(existing.client, command({ versionId: retained })),
        "NOT_FOUND",
      );
      expect((await start(existing.client)).data.versionId).toBe(published);
      const newcomer = await user();
      failure(await start(newcomer.client), "NOT_FOUND");
      expect(
        (await start(newcomer.client, command({ versionId: retained }))).data
          .versionId,
      ).toBe(retained);
      expect(
        await sql(
          `select pinned_version_id from public.enrollments where user_id='${existing.appId}';`,
        ),
      ).toBe(published);
    } finally {
      await sql(
        `update public.courses set active_version_id='${published}' where id='${course}';`,
      );
    }
  });
  it("rejects mismatched snapshots, lessons, sections and withdrawn content without learner writes", async () => {
    const learner = await user();
    const before = await state(learner);
    for (const overrides of [
      { versionId: draft },
      { versionId: retained },
      { lessonId: "e4000000-0000-4000-8000-000000000002" },
      { lessonId: "e4000000-0000-4000-8000-000000000003" },
      { sectionId: "a4000000-0000-4000-8000-000000000002" },
      {
        courseId: withdrawn,
        versionId: "d4000000-0000-4000-8000-000000000003",
        lessonId: "e4000000-0000-4000-8000-000000000002",
      },
    ])
      failure(await start(learner.client, command(overrides)), "NOT_FOUND");
    expect(await state(learner)).toEqual(before);
  });
  it("validates strict DTOs and decimal bigint epochs without accepting coercions", async () => {
    const learner = await user();
    const before = await state(learner);
    for (const overrides of [
      { schemaVersion: 2 },
      { unexpected: true },
      { userId: learner.appId },
      { mutationId: "invalid" },
      { courseId: course.toUpperCase() },
      { expectedWorkspaceEpoch: 0 },
      { expectedWorkspaceEpoch: "01" },
      { expectedWorkspaceEpoch: "-1" },
      { expectedWorkspaceEpoch: "9223372036854775808" },
      { sectionId: null },
      { sectionId: "invalid" },
    ])
      failure(await start(learner.client, command(overrides)), "INVALID_INPUT");
    for (const input of [null, [], "invalid", true, {}])
      failure(await start(learner.client, input), "INVALID_INPUT");
    for (const field of [
      "schemaVersion",
      "mutationId",
      "courseId",
      "expectedWorkspaceEpoch",
      "versionId",
      "lessonId",
    ])
      failure(
        await start(learner.client, command({ [field]: undefined })),
        "INVALID_INPUT",
      );
    expect(await state(learner)).toEqual(before);
  });
  it("checks the virtual and persisted epochs before applying work and preserves large integers", async () => {
    const learner = await user();
    failure(
      await start(learner.client, command({ expectedWorkspaceEpoch: "1" })),
      "WORKSPACE_CHANGED",
    );
    expect((await state(learner)).enrollments).toBe(0);
    await start(learner.client);
    await sql(
      `update public.enrollments set workspace_epoch=9007199254740993 where user_id='${learner.appId}';`,
    );
    const before = await state(learner);
    const stale = await start(learner.client);
    failure(stale, "WORKSPACE_CHANGED");
    expect(stale.error.currentWorkspaceEpoch).toBe("9007199254740993");
    expect(await state(learner)).toEqual(before);
    const current = await start(
      learner.client,
      command({ expectedWorkspaceEpoch: "9007199254740993" }),
    );
    expect(current.data.workspaceEpoch).toBe("9007199254740993");
  });
  it("replays a lost response exactly, detects key reuse and marks acknowledgement from an older epoch", async () => {
    const learner = await user();
    const input = command({ sectionId: section });
    const original = await start(learner.client, input);
    const before = await state(learner);
    const replay = await start(learner.client, input);
    expect(replay).toEqual({
      ...original,
      requestId: expect.any(String),
      replayed: true,
    });
    expect(replay.requestId).not.toBe(original.requestId);
    expect(await state(learner)).toEqual(before);
    failure(
      await start(learner.client, { ...input, sectionId: undefined }),
      "IDEMPOTENCY_MISMATCH",
    );
    await sql(
      `update public.enrollments set workspace_epoch=1 where user_id='${learner.appId}';`,
    );
    const older = await start(learner.client, input);
    expect(older).toEqual({
      ...original,
      requestId: expect.any(String),
      replayed: true,
      workspaceChanged: true,
      currentWorkspaceEpoch: "1",
    });
  });
  it("serializes simultaneous identical and different mutation keys without duplicate quotas", async () => {
    const learner = await user();
    const input = command();
    const identical = await Promise.all(
      Array.from({ length: 8 }, () => start(learner.client, input)),
    );
    expect(
      identical.filter((result) => result.replayed === false),
    ).toHaveLength(1);
    expect(
      identical.every(
        (result) => result.ok && result.data.workspaceRevision === "1",
      ),
    ).toBe(true);
    const differing = await Promise.all(
      Array.from({ length: 6 }, () =>
        start(learner.client, command({ sectionId: section })),
      ),
    );
    expect(
      differing.every(
        (result) =>
          result.ok && !result.replayed && result.data.revision === "1",
      ),
    ).toBe(true);
    expect(
      differing
        .map((result) => BigInt(result.data.workspaceRevision))
        .sort((a, b) => (a < b ? -1 : 1)),
    ).toEqual([2n, 3n, 4n, 5n, 6n, 7n]);
    expect(await state(learner)).toMatchObject({
      enrollments: 1,
      progress: 1,
      receipts: 7,
      quota: { enrollment_count: 1, study_record_count: 1 },
    });
  });
  it("preserves completed progress and its review flag while updating resume activity", async () => {
    const learner = await user();
    await start(learner.client);
    await sql(
      `update public.lesson_progress set status='completed', completed_at='2026-01-01T00:00:00Z', completed_version_id='${published}', needs_review=true, revision=7 where user_id='${learner.appId}';`,
    );
    const result = await start(learner.client, command({ sectionId: section }));
    expect(result.data).toMatchObject({
      status: "completed",
      completedAt: expect.stringMatching(/^2026-01-01T00:00:00(?:\.0+)?Z$/),
      completedVersionId: published,
      needsReview: true,
      revision: "7",
      workspaceRevision: "2",
      lastSectionId: section,
    });
  });
  it("promotes existing not_started progress once without charging another study row", async () => {
    const learner = await user();
    await start(learner.client);
    await sql(
      `update public.lesson_progress set status='not_started',needs_review=true,revision=4 where user_id='${learner.appId}';`,
    );
    const result = await start(learner.client);
    expect(result.data).toMatchObject({
      status: "in_progress",
      needsReview: true,
      revision: "5",
    });
    expect((await state(learner)).quota.study_record_count).toBe(1);
  });
  it("fails closed for inactive and unlinked identities, including receipt replay", async () => {
    const learner = await user();
    const input = command();
    await start(learner.client, input);
    const before = await state(learner);
    await sql(
      `update public.profiles set account_state='deleting' where user_id='${learner.appId}';`,
    );
    failure(await start(learner.client, input), "FORBIDDEN");
    await sql(
      `update public.profiles set account_state='active' where user_id='${learner.appId}'; delete from private.auth_identities where user_id='${learner.appId}';`,
    );
    failure(await start(learner.client, input), "UNAUTHENTICATED");
    expect(await state(learner)).toEqual(before);
  });
  it("isolates learners and owner and denies all browser progress writes", async () => {
    const learner = await user();
    const other = await user();
    await start(learner.client);
    await sql(
      `insert into private.platform_owner(id,user_id) values(1,'${other.appId}');`,
    );
    try {
      const ownerBefore = await state(other);
      failure(
        await start(
          other.client,
          command({
            courseId: withdrawn,
            versionId: "d4000000-0000-4000-8000-000000000003",
            lessonId: "e4000000-0000-4000-8000-000000000002",
          }),
        ),
        "NOT_FOUND",
      );
      expect(await state(other)).toEqual(ownerBefore);
      for (const client of [other.client, learner.client]) {
        const read = await client
          .from("lesson_progress")
          .select("user_id")
          .eq("user_id", learner.appId);
        expect(read.error).toBeNull();
        expect(read.data).toEqual(
          client === learner.client ? [{ user_id: learner.appId }] : [],
        );
      }
      for (const client of [guest, other.client, learner.client]) {
        expect(
          (
            await client.from("lesson_progress").insert({
              user_id: learner.appId,
              course_id: course,
              lesson_id: lesson,
              status: "in_progress",
              revision: 1,
            })
          ).error?.code,
        ).toBe("42501");
        expect(
          (
            await client
              .from("lesson_progress")
              .update({ status: "completed" })
              .eq("user_id", learner.appId)
          ).error?.code,
        ).toBe("42501");
        expect(
          (
            await client
              .from("lesson_progress")
              .delete()
              .eq("user_id", learner.appId)
          ).error?.code,
        ).toBe("42501");
      }
    } finally {
      await sql(
        `delete from private.platform_owner where user_id='${other.appId}';`,
      );
    }
  });
  it("enforces enrollment and record limits atomically while allowing existing progress", async () => {
    for (const column of ["enrollment_count", "study_record_count"]) {
      const learner = await user();
      const limit = column === "enrollment_count" ? 1000 : 10000;
      await sql(
        `update private.user_quotas set ${column}=${limit} where user_id='${learner.appId}';`,
      );
      const before = await state(learner);
      failure(await start(learner.client), "QUOTA_EXCEEDED");
      expect(await state(learner)).toEqual(before);
    }
    const learner = await user();
    await start(learner.client);
    await sql(
      `update private.user_quotas set enrollment_count=1000,study_record_count=10000 where user_id='${learner.appId}';`,
    );
    expect((await start(learner.client)).ok).toBe(true);
    expect((await state(learner)).quota).toMatchObject({
      enrollment_count: 1000,
      study_record_count: 10000,
    });
  });
  it("rejects revision overflow without partial progress, resume, receipt or quota writes", async () => {
    const learner = await user();
    await start(learner.client);
    await sql(
      `update public.enrollments set workspace_revision=9223372036854775807 where user_id='${learner.appId}';`,
    );
    const before = await state(learner);
    failure(
      await start(learner.client, command({ sectionId: section })),
      "RETRYABLE_FAILURE",
    );
    expect(await state(learner)).toEqual(before);
    expect(
      await sql(
        `select last_section_id is null from public.enrollments where user_id='${learner.appId}';`,
      ),
    ).toBe("t");
  });
  it("rejects progress promotion overflow while allowing completed progress at the maximum revision", async () => {
    const learner = await user();
    await start(learner.client);
    await sql(
      `update public.lesson_progress set status='not_started',revision=9223372036854775807 where user_id='${learner.appId}';`,
    );
    const before = await state(learner);
    failure(await start(learner.client), "RETRYABLE_FAILURE");
    expect(await state(learner)).toEqual(before);
    await sql(
      `update public.lesson_progress set status='completed',completed_at='2026-01-01T00:00:00Z',completed_version_id='${published}' where user_id='${learner.appId}';`,
    );
    const completed = await start(learner.client);
    expect(completed).toMatchObject({
      ok: true,
      data: {
        status: "completed",
        revision: "9223372036854775807",
        workspaceRevision: "2",
      },
    });
  });
  it("reserves mutation identifiers across operation kinds", async () => {
    const learner = await user();
    const input = command();
    await start(learner.client, input);
    await sql(
      `update private.mutation_receipts set operation='save_note' where user_id='${learner.appId}';`,
    );
    const before = await state(learner);
    failure(await start(learner.client, input), "IDEMPOTENCY_MISMATCH");
    expect(await state(learner)).toEqual(before);
  });
  it("expires receipts and permits retry of a previously rejected mutation", async () => {
    const learner = await user();
    const input = command();
    await sql(
      `update private.user_quotas set enrollment_count=1000 where user_id='${learner.appId}';`,
    );
    failure(await start(learner.client, input), "QUOTA_EXCEEDED");
    await sql(
      `update private.user_quotas set enrollment_count=0 where user_id='${learner.appId}';`,
    );
    const accepted = await start(learner.client, input);
    expect(accepted).toMatchObject({
      ok: true,
      replayed: false,
      data: { workspaceRevision: "1" },
    });
    await sql(
      `update private.mutation_receipts set created_at=now()-interval '8 days', expires_at=now()-interval '1 day' where user_id='${learner.appId}';`,
    );
    const expired = await start(learner.client, input);
    expect(expired).toMatchObject({
      ok: true,
      replayed: false,
      data: { workspaceRevision: "2", revision: "1" },
    });
    expect(await state(learner)).toMatchObject({
      receipts: 1,
      quota: { enrollment_count: 1, study_record_count: 1 },
    });
  });
  it("uses separate request and study buckets, permits bounded replay and commits rejection accounting", async () => {
    const learner = await user();
    const input = command();
    const original = await start(learner.client, input);
    // Freeze the exhausted fixture bucket ahead of trusted time so subprocess
    // latency cannot refill it; core SQL tests verify actual refill separately.
    await sql(
      `update private.security_counters set tokens=0,updated_at=now()+interval '1 minute' where user_id='${learner.appId}' and action='study';`,
    );
    expect(await start(learner.client, input)).toMatchObject({
      ok: true,
      replayed: true,
      data: original.data,
    });
    const before = await state(learner);
    const requestUpdatedBefore = await sql(
      `select updated_at::text from private.security_counters where user_id='${learner.appId}' and action='request';`,
    );
    const rejected = await start(learner.client);
    failure(rejected, "RATE_LIMITED");
    expect(rejected.error.retryAfterSeconds).toBeGreaterThan(0);
    expect(await state(learner)).toEqual(before);
    const requestUpdatedAfter = await sql(
      `select updated_at::text from private.security_counters where user_id='${learner.appId}' and action='request';`,
    );
    expect(Date.parse(requestUpdatedAfter)).toBeGreaterThan(
      Date.parse(requestUpdatedBefore),
    );
    // Refill only the study budget: replay still obeys the independent request limit.
    await sql(
      `update private.security_counters set tokens=case when action='request' then 0 else 30 end,updated_at=now()+interval '1 minute' where user_id='${learner.appId}';`,
    );
    failure(await start(learner.client, input), "RATE_LIMITED");
    expect(await state(learner)).toEqual(before);
  });
  it("starts through the real HTTP handler with a verified user bearer and matching idempotency header", async () => {
    const learner = await user();
    const session = await learner.client.auth.getSession();
    const token = session.data.session?.access_token;
    if (!token) throw new Error("Fixture login has no bearer");
    const handler = createApplicationHandler(
      loadServerConfig({
        APP_ENV: "test",
        SUPABASE_URL: url!,
        SUPABASE_PUBLISHABLE_KEY: key!,
        APP_ORIGIN: "http://localhost:5173",
        RELEASE: "start-lesson-integration",
        REQUEST_TIMEOUT_MS: "10000",
      }),
      fetch,
      () => {},
    );
    const server = createServer(handler);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const address = server.address();
      if (!address || typeof address === "string")
        throw new Error("No test listener");
      const input = command();
      const endpoint = `http://127.0.0.1:${address.port}/api/v1/lessons/start`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          "idempotency-key": input.mutationId,
        },
        body: JSON.stringify(input),
      });
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      const body = await response.json();
      expect(body).toMatchObject({
        ok: true,
        mutationId: input.mutationId,
        replayed: false,
        data: { status: "in_progress", revision: "1" },
      });
      const before = await state(learner);
      const invalid = await fetch(endpoint, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          "idempotency-key": randomUUID(),
        },
        body: JSON.stringify(input),
      });
      expect(invalid.status).toBe(400);
      expect(await invalid.json()).toMatchObject({
        ok: false,
        error: { code: "INVALID_INPUT" },
      });
      expect(await state(learner)).toEqual(before);
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
