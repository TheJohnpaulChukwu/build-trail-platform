import { sql } from "../helpers/local-database.js";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { NavigationResultSchema } from "../../../shared/contracts/resume-navigation.js";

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
const course = "ca000000-0000-4000-8000-000000000001";
const withdrawn = "ca000000-0000-4000-8000-000000000002";
const published = "da000000-0000-4000-8000-000000000001";
const retained = "da000000-0000-4000-8000-000000000004";
const lesson = "ea000000-0000-4000-8000-000000000001";
const section = "aa000000-0000-4000-8000-000000000001";
const milestone = "fa000000-0000-4000-8000-000000000001";
type Learner = { client: SupabaseClient; appId: string; subject: string };
const users: Learner[] = [];
async function user(): Promise<Learner> {
  const email = `navigation-${randomUUID()}@example.test`;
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
    versionId: published,
    expectedWorkspaceEpoch: "0",
    lessonId: lesson,
    sectionId: null,
    ...overrides,
  };
}
function navigation(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    mutationId: randomUUID(),
    courseId: course,
    versionId: published,
    expectedWorkspaceEpoch: "0",
    expectedNavigationRevision: "0",
    expandedMilestoneIds: [milestone],
    ...overrides,
  };
}
async function save(client: SupabaseClient, operation: string, input: unknown) {
  const result = await client.rpc(operation, { command: input });
  expect(result.error).toBeNull();
  NavigationResultSchema.parse(result.data);
  return result.data;
}
async function state(fixture: Learner) {
  return JSON.parse(
    await sql(`select jsonb_build_object(
    'enrollments', (select count(*) from public.enrollments where user_id='${fixture.appId}'),
    'checklists', (select count(*) from public.checklist_answers where user_id='${fixture.appId}'),
    'enrollmentRows', (select coalesce(jsonb_agg(to_jsonb(e)), '[]'::jsonb) from public.enrollments e where user_id='${fixture.appId}'),
    'answerRows', (select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) from public.checklist_answers p where user_id='${fixture.appId}'),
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
    .replaceAll("1000000-", "a000000-")
    .replaceAll("fixture-course", "navigation-fixture-course")
    .replaceAll("withdrawn-fixture", "navigation-withdrawn-fixture")
    .replaceAll("former-fixture", "navigation-former-fixture");
  const milestones = `insert into public.milestone_versions(version_id,course_id,milestone_id,title,position)
    select '${published}','${course}',('fa000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'Synthetic milestone',n-1 from generate_series(2,50) n;`;
  await sql(
    `begin; ${seed.replace(" update public.course_versions set state='ready'", milestones + " update public.course_versions set state='ready'")} commit;`,
  );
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

it("exposes both navigation RPCs but denies anonymous calls", async () => {
  for (const operation of ["touch_resume", "save_navigation"]) {
    const result = await guest.rpc(operation, { command: command() });
    expect(result.error?.code).toBe("42501");
  }
});
it("remembers a section, explicitly clears it, and advances activity without creating progress", async () => {
  const learner = await user();
  const first = await save(
    learner.client,
    "touch_resume",
    command({ sectionId: section }),
  );
  expect(first).toMatchObject({
    ok: true,
    data: {
      lastLessonId: lesson,
      lastSectionId: section,
      workspaceRevision: "1",
      navigationRevision: "0",
      lastActivityAt: expect.any(String),
    },
  });
  const second = await save(learner.client, "touch_resume", command());
  expect(second).toMatchObject({
    ok: true,
    data: {
      lastSectionId: null,
      workspaceRevision: "2",
      navigationRevision: "0",
    },
  });
  expect(Date.parse(second.data.lastActivityAt)).toBeGreaterThan(
    Date.parse(first.data.lastActivityAt),
  );
  expect((await state(learner)).quota).toMatchObject({
    enrollment_count: 1,
    study_record_count: 0,
    text_bytes: 0,
  });
  expect(
    await sql(
      `select count(*) from public.lesson_progress where user_id='${learner.appId}';`,
    ),
  ).toBe("0");
});
it("saves expanded milestones with CAS, preserves resume and records no-op receipts", async () => {
  const learner = await user();
  const resume = await save(
    learner.client,
    "touch_resume",
    command({ sectionId: section }),
  );
  const first = await save(learner.client, "save_navigation", navigation());
  expect(first).toMatchObject({
    ok: true,
    data: {
      expandedMilestoneIds: [milestone],
      navigationRevision: "1",
      workspaceRevision: "2",
      lastSectionId: section,
      lastActivityAt: resume.data.lastActivityAt,
    },
  });
  const same = await save(
    learner.client,
    "save_navigation",
    navigation({ expectedNavigationRevision: "1" }),
  );
  expect(same.data).toEqual(first.data);
  failure(
    await save(learner.client, "save_navigation", navigation()),
    "CONFLICT",
  );
  const cleared = await save(
    learner.client,
    "save_navigation",
    navigation({ expectedNavigationRevision: "1", expandedMilestoneIds: [] }),
  );
  expect(cleared).toMatchObject({
    ok: true,
    data: {
      navigationRevision: "2",
      workspaceRevision: "3",
      expandedMilestoneIds: [],
    },
  });
  expect((await state(learner)).receipts).toBe(4);
});
it("creates a bounded enrollment for an empty first navigation save without activity", async () => {
  const learner = await user();
  const first = await save(
    learner.client,
    "save_navigation",
    navigation({ expandedMilestoneIds: [] }),
  );
  expect(first).toMatchObject({
    ok: true,
    data: {
      workspaceRevision: "1",
      navigationRevision: "0",
      lastLessonId: null,
      lastSectionId: null,
      lastActivityAt: null,
      expandedMilestoneIds: [],
    },
  });
  expect(
    (
      await save(
        learner.client,
        "save_navigation",
        navigation({ expandedMilestoneIds: [] }),
      )
    ).data,
  ).toEqual(first.data);
  expect((await state(learner)).quota).toMatchObject({
    enrollment_count: 1,
    study_record_count: 0,
    text_bytes: 0,
  });
});
it("replays original acknowledgements across later changes and rejects changed mutation payloads", async () => {
  for (const [operation, input] of [
    ["touch_resume", command({ sectionId: section })],
    ["save_navigation", navigation()],
  ] as const) {
    const learner = await user();
    const first = await save(learner.client, operation, input);
    expect(first.ok).toBe(true);
    const replay = await save(learner.client, operation, input);
    expect(replay).toMatchObject({
      ok: true,
      replayed: true,
      data: first.data,
    });
    expect(replay.requestId).not.toBe(first.requestId);
    failure(
      await save(learner.client, operation, { ...input, versionId: retained }),
      "IDEMPOTENCY_MISMATCH",
    );
    await sql(
      `update public.enrollments set workspace_epoch=1 where user_id='${learner.appId}';`,
    );
    expect(await save(learner.client, operation, input)).toMatchObject({
      ok: true,
      replayed: true,
      workspaceChanged: true,
      currentWorkspaceEpoch: "1",
      data: first.data,
    });
  }
  const other = await user();
  const input = navigation();
  const first = await save(other.client, "save_navigation", input);
  await save(
    other.client,
    "save_navigation",
    navigation({ expectedNavigationRevision: "1", expandedMilestoneIds: [] }),
  );
  expect((await save(other.client, "save_navigation", input)).data).toEqual(
    first.data,
  );
  failure(
    await save(
      other.client,
      "touch_resume",
      command({ mutationId: input.mutationId }),
    ),
    "IDEMPOTENCY_MISMATCH",
  );
});
it("checks workspace epoch before navigation CAS and rejects absent nonzero revisions", async () => {
  const learner = await user();
  failure(
    await save(
      learner.client,
      "save_navigation",
      navigation({ expectedNavigationRevision: "1" }),
    ),
    "CONFLICT",
  );
  await save(learner.client, "touch_resume", command());
  await sql(
    `update public.enrollments set workspace_epoch=2 where user_id='${learner.appId}';`,
  );
  failure(
    await save(
      learner.client,
      "save_navigation",
      navigation({ expectedNavigationRevision: "99" }),
    ),
    "WORKSPACE_CHANGED",
  );
  failure(
    await save(learner.client, "touch_resume", command()),
    "WORKSPACE_CHANGED",
  );
});
it("rejects invalid command fields and duplicate/oversized milestone lists without state changes", async () => {
  const learner = await user();
  const before = await state(learner);
  for (const input of [
    null,
    [],
    {},
    { ...command(), sectionId: undefined },
    command({ sectionId: 2 }),
    command({ expectedRevision: "0" }),
    command({ lastActivityAt: "2026-01-01" }),
    command({ userId: learner.appId }),
  ])
    failure(await save(learner.client, "touch_resume", input), "INVALID_INPUT");
  for (const extra of [
    { expandedMilestoneIds: [milestone, milestone] },
    { expandedMilestoneIds: [null] },
    { expandedMilestoneIds: Array(51).fill(milestone) },
    { expectedNavigationRevision: 0 },
    { expectedNavigationRevision: "01" },
    { expectedNavigationRevision: "9223372036854775808" },
    { sectionId: null },
    { lessonId: lesson },
    { expectedRevision: "0" },
  ])
    failure(
      await save(learner.client, "save_navigation", navigation(extra)),
      "INVALID_INPUT",
    );
  expect(await state(learner)).toEqual(before);
});
it("validates lesson/section kinds and milestone membership in the pinned published edition", async () => {
  const learner = await user();
  for (const extra of [
    { sectionId: milestone },
    { sectionId: "aa000000-0000-4000-8000-000000000002" },
    { lessonId: "ea000000-0000-4000-8000-000000000003" },
    { versionId: retained },
    { versionId: "da000000-0000-4000-8000-000000000002" },
  ])
    failure(
      await save(learner.client, "touch_resume", command(extra)),
      "NOT_FOUND",
    );
  failure(
    await save(
      learner.client,
      "save_navigation",
      navigation({ expandedMilestoneIds: [section] }),
    ),
    "NOT_FOUND",
  );
  failure(
    await save(
      learner.client,
      "save_navigation",
      navigation({ versionId: retained }),
    ),
    "NOT_FOUND",
  );
  await sql(
    `insert into public.enrollments(user_id,course_id,pinned_version_id) values('${learner.appId}','${course}','${retained}'); update private.user_quotas set enrollment_count=1 where user_id='${learner.appId}';`,
  );
  failure(await save(learner.client, "touch_resume", command()), "NOT_FOUND");
  expect(
    (
      await save(
        learner.client,
        "touch_resume",
        command({ versionId: retained }),
      )
    ).ok,
  ).toBe(true);
  expect(
    (
      await save(
        learner.client,
        "save_navigation",
        navigation({ versionId: retained }),
      )
    ).ok,
  ).toBe(true);
});
it("denies resume on withdrawal while retaining private navigation edits and reads", async () => {
  const learner = await user();
  await save(learner.client, "touch_resume", command());
  await sql(
    `update public.courses set visibility='withdrawn' where id='${course}';`,
  );
  try {
    failure(await save(learner.client, "touch_resume", command()), "NOT_FOUND");
    expect(
      (await save(learner.client, "save_navigation", navigation())).ok,
    ).toBe(true);
    const fresh = await user();
    failure(
      await save(fresh.client, "save_navigation", navigation()),
      "NOT_FOUND",
    );
    expect(
      (await learner.client.from("enrollments").select("course_id")).data,
    ).toHaveLength(1);
  } finally {
    await sql(
      `update public.courses set visibility='listed' where id='${course}';`,
    );
  }
});
it("enforces enrollment capacity but allows navigation at text/study limits", async () => {
  const learner = await user();
  await sql(
    `update private.user_quotas set enrollment_count=1000,study_record_count=10000,text_bytes=10485760 where user_id='${learner.appId}';`,
  );
  for (const [operation, input] of [
    ["touch_resume", command()],
    ["save_navigation", navigation()],
  ] as const)
    failure(await save(learner.client, operation, input), "QUOTA_EXCEEDED");
  await sql(
    `update private.user_quotas set enrollment_count=999 where user_id='${learner.appId}';`,
  );
  expect((await save(learner.client, "touch_resume", command())).ok).toBe(true);
  expect((await save(learner.client, "save_navigation", navigation())).ok).toBe(
    true,
  );
  expect((await state(learner)).quota).toMatchObject({
    enrollment_count: 1000,
    study_record_count: 10000,
    text_bytes: 10485760,
  });
});
it("fails counter overflow atomically while permitting navigation no-ops", async () => {
  const learner = await user();
  await save(learner.client, "save_navigation", navigation());
  await sql(
    `update public.enrollments set workspace_revision=9223372036854775807,navigation_revision=9223372036854775807 where user_id='${learner.appId}';`,
  );
  const before = await state(learner);
  failure(
    await save(learner.client, "touch_resume", command()),
    "RETRYABLE_FAILURE",
  );
  failure(
    await save(
      learner.client,
      "save_navigation",
      navigation({
        expectedNavigationRevision: "9223372036854775807",
        expandedMilestoneIds: [],
      }),
    ),
    "RETRYABLE_FAILURE",
  );
  expect(await state(learner)).toEqual(before);
  expect(
    (
      await save(
        learner.client,
        "save_navigation",
        navigation({ expectedNavigationRevision: "9223372036854775807" }),
      )
    ).ok,
  ).toBe(true);
});
it("isolates private reads and denies direct writes, inactive accounts, and unlinked identities", async () => {
  const learner = await user();
  const other = await user();
  await save(learner.client, "touch_resume", command());
  await sql(
    `insert into private.platform_owner(id,user_id) values(1,'${other.appId}');`,
  );
  for (const client of [guest, other.client])
    expect(
      (await client.from("enrollments").select("course_id")).data ?? [],
    ).toEqual([]);
  expect(
    (
      await learner.client
        .from("enrollments")
        .update({ last_section_id: section })
        .eq("course_id", course)
    ).error,
  ).not.toBeNull();
  await sql(
    `update public.profiles set account_state='deleting' where user_id='${learner.appId}';`,
  );
  for (const [op, input] of [
    ["touch_resume", command()],
    ["save_navigation", navigation()],
  ] as const)
    failure(await save(learner.client, op, input), "FORBIDDEN");
  await sql(
    `update public.profiles set account_state='active' where user_id='${learner.appId}'; delete from private.auth_identities where user_id='${learner.appId}';`,
  );
  for (const [op, input] of [
    ["touch_resume", command()],
    ["save_navigation", navigation()],
  ] as const)
    failure(await save(learner.client, op, input), "UNAUTHENTICATED");
  expect((await state(learner)).enrollments).toBe(1);
});

it("accepts 50 real milestones and rejects a milestone outside the retained edition", async () => {
  const learner = await user();
  const ids = Array.from(
    { length: 50 },
    (_, i) => `fa000000-0000-4000-8000-${(i + 1).toString().padStart(12, "0")}`,
  );
  expect(
    (
      await save(
        learner.client,
        "save_navigation",
        navigation({ expandedMilestoneIds: ids }),
      )
    ).data.expandedMilestoneIds,
  ).toEqual(ids);
  const old = await user();
  await sql(
    `insert into public.enrollments(user_id,course_id,pinned_version_id) values('${old.appId}','${course}','${retained}'); update private.user_quotas set enrollment_count=1 where user_id='${old.appId}';`,
  );
  failure(
    await save(
      old.client,
      "save_navigation",
      navigation({ versionId: retained, expandedMilestoneIds: [ids[1]] }),
    ),
    "NOT_FOUND",
  );
});
it("shares rate budgets, permits receipt replay at study capacity, and bounds replay requests", async () => {
  for (const [operation, input] of [
    ["touch_resume", command()],
    ["save_navigation", navigation()],
  ] as const) {
    const learner = await user();
    const first = await save(learner.client, operation, input);
    await sql(
      `update private.security_counters set tokens=0,updated_at=clock_timestamp()+interval '1 minute' where user_id='${learner.appId}' and action='study';`,
    );
    expect(await save(learner.client, operation, input)).toMatchObject({
      ok: true,
      replayed: true,
      data: first.data,
    });
    failure(
      await save(learner.client, operation, {
        ...input,
        mutationId: randomUUID(),
      }),
      "RATE_LIMITED",
    );
    await sql(
      `update private.security_counters set tokens=0,updated_at=clock_timestamp()+interval '1 minute' where user_id='${learner.appId}' and action='request';`,
    );
    failure(await save(learner.client, operation, input), "RATE_LIMITED");
  }
});
it("leaves completed progress and private text unchanged", async () => {
  const learner = await user();
  const completed = await learner.client.rpc("set_lesson_status", {
    command: {
      schemaVersion: 1,
      mutationId: randomUUID(),
      courseId: course,
      versionId: published,
      lessonId: lesson,
      expectedWorkspaceEpoch: "0",
      expectedRevision: "0",
      status: "completed",
    },
  });
  expect(completed.data.ok).toBe(true);
  const note = await learner.client.rpc("save_note", {
    command: {
      schemaVersion: 1,
      mutationId: randomUUID(),
      courseId: course,
      lessonId: lesson,
      expectedWorkspaceEpoch: "0",
      expectedRevision: "0",
      body: "Retained study work",
    },
  });
  expect(note.data.ok).toBe(true);
  const snapshot = () =>
    sql(
      `select jsonb_build_object('progress',(select to_jsonb(p) from public.lesson_progress p where user_id='${learner.appId}'),'note',(select to_jsonb(n) from public.lesson_notes n where user_id='${learner.appId}'),'quota',(select to_jsonb(q) from private.user_quotas q where user_id='${learner.appId}'))::text;`,
    );
  const before = await snapshot();
  expect((await save(learner.client, "touch_resume", command())).ok).toBe(true);
  expect((await save(learner.client, "save_navigation", navigation())).ok).toBe(
    true,
  );
  expect(await snapshot()).toBe(before);
});

it("persists outline and section position through browser transport without another account seeing it", async () => {
  const { studyHttp } = await import("../helpers/study-http.js");
  const { readWorkspace, writeNavigation, readPreferences, writePreferences } =
    await import("../../../frontend/src/infrastructure/http/settings.js");
  const { TouchResumeCommandSchema, SaveNavigationCommandSchema } =
    await import("../../../shared/contracts/resume-navigation.js");
  const learner = await user(),
    other = await user();
  const http = await studyHttp(learner.client),
    second = await studyHttp(other.client);
  const signal = new AbortController().signal;
  try {
    const before = await readWorkspace(
      http.request,
      learner.appId,
      course,
      signal,
    );
    await writeNavigation(
      http.request,
      learner.appId,
      {
        operation: "save_navigation",
        command: SaveNavigationCommandSchema.parse(
          navigation({ expectedNavigationRevision: before.navigationRevision }),
        ),
      },
      signal,
    );
    await writeNavigation(
      http.request,
      learner.appId,
      {
        operation: "touch_resume",
        command: TouchResumeCommandSchema.parse(
          command({ sectionId: section }),
        ),
      },
      signal,
    );
    expect(
      await readWorkspace(http.request, learner.appId, course, signal),
    ).toMatchObject({
      lastLessonId: lesson,
      lastSectionId: section,
      expandedMilestoneIds: [milestone],
    });
    expect(
      await readWorkspace(second.request, other.appId, course, signal),
    ).toMatchObject({ lastLessonId: null, expandedMilestoneIds: [] });
    const prefs = await readPreferences(http.request, learner.appId, signal);
    await writePreferences(
      http.request,
      learner.appId,
      {
        schemaVersion: 1,
        mutationId: randomUUID(),
        expectedRevision: prefs.revision,
        patch: {
          theme: "dark",
          readingFont: "mono",
          readingSize: "extra_large",
          focus: true,
        },
      },
      signal,
    );
    expect(
      await readPreferences(http.request, learner.appId, signal),
    ).toMatchObject({
      theme: "dark",
      readingFont: "mono",
      readingSize: "extra_large",
      focus: true,
    });
    expect(
      await readPreferences(second.request, other.appId, signal),
    ).not.toMatchObject({ focus: true });
  } finally {
    await http.close();
    await second.close();
  }
});
