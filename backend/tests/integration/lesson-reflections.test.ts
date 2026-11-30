import { sql } from "../helpers/local-database.js";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { SaveReflectionResultSchema } from "../../../shared/contracts/lesson-reflections.js";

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
const course = "c7000000-0000-4000-8000-000000000001";
const withdrawn = "c7000000-0000-4000-8000-000000000002";
const published = "d7000000-0000-4000-8000-000000000001";
const retained = "d7000000-0000-4000-8000-000000000004";
const lesson = "e7000000-0000-4000-8000-000000000001";
const item = "a7000000-0000-4000-8000-000000000010";
const secondItem = "a7000000-0000-4000-8000-000000000011";
const archivedItem = "a7000000-0000-4000-8000-000000000012";
type Learner = { client: SupabaseClient; appId: string; subject: string };
const users: Learner[] = [];
async function user(): Promise<Learner> {
  const email = `reflections-${randomUUID()}@example.test`;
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
    expectedRevision: "0",
    body: "Original answer",
    lessonId: lesson,
    itemId: item,
    ...overrides,
  };
}
async function save(client: SupabaseClient, input: unknown = command()) {
  const result = await client.rpc("save_reflection", { command: input });
  expect(result.error).toBeNull();
  SaveReflectionResultSchema.parse(result.data);
  return result.data;
}
async function state(fixture: Learner) {
  return JSON.parse(
    await sql(`select jsonb_build_object(
    'enrollments', (select count(*) from public.enrollments where user_id='${fixture.appId}'),
    'reflections', (select count(*) from public.reflection_answers where user_id='${fixture.appId}'),
    'enrollmentRows', (select coalesce(jsonb_agg(to_jsonb(e)), '[]'::jsonb) from public.enrollments e where user_id='${fixture.appId}'),
    'answerRows', (select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) from public.reflection_answers p where user_id='${fixture.appId}'),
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
    .replaceAll("1000000-", "7000000-")
    .replaceAll("fixture-course", "reflections-fixture-course")
    .replaceAll("withdrawn-fixture", "reflections-withdrawn-fixture")
    .replaceAll("former-fixture", "reflections-former-fixture");
  const reflectionSeed = `
    insert into public.item_identities(course_id,lesson_id,item_id,kind) values
      ('${course}','${lesson}','${item}','reflection'),
      ('${course}','${lesson}','${secondItem}','reflection'),
      ('${course}','${lesson}','${archivedItem}','reflection'),
      ('${withdrawn}','e7000000-0000-4000-8000-000000000002','a7000000-0000-4000-8000-000000000013','reflection'),
      ('${course}','e7000000-0000-4000-8000-000000000003','a7000000-0000-4000-8000-000000000014','reflection'),
      ('${course}','${lesson}','a7000000-0000-4000-8000-000000000015','checklist');
    insert into public.item_versions(version_id,course_id,lesson_id,item_id,kind,label,position)
      select v.id,'${course}','${lesson}',i.item_id,'reflection','Synthetic reflection',i.position
      from public.course_versions v cross join (values ('${item}'::uuid,0),('${secondItem}'::uuid,1),('${archivedItem}'::uuid,2)) i(item_id,position)
      where v.course_id='${course}' and (i.item_id <> '${archivedItem}'::uuid or v.id='${retained}');
  `;
  await sql(
    `begin; ${seed.replace(" update public.course_versions set state='ready'", reflectionSeed + " update public.course_versions set state='ready'")} commit;`,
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

it("exposes save_reflection but denies anonymous callers", async () => {
  const result = await guest.rpc("save_reflection", { command: command() });
  expect(result.error?.code).toBe("42501");
});

it("creates, edits and clears exact private text without changing progress or navigation", async () => {
  const learner = await user();
  const input = command({
    body: "  café e\u0301 😀\r\n\t<script>private</script>  ",
  });
  const created = await save(learner.client, input);
  expect(created).toMatchObject({
    ok: true,
    replayed: false,
    data: {
      courseId: course,
      lessonId: lesson,
      itemId: item,
      revision: "1",
      workspaceRevision: "1",
      workspaceEpoch: "0",
    },
  });
  expect(created.data).not.toHaveProperty("body");
  const read = await learner.client
    .from("reflection_answers")
    .select("body,revision");
  expect(read.error).toBeNull();
  expect(read.data).toEqual([{ body: input.body, revision: 1 }]);
  const noop = await save(
    learner.client,
    command({ body: input.body, expectedRevision: "1" }),
  );
  expect(noop.data).toEqual(created.data);
  const cleared = await save(
    learner.client,
    command({ body: "", expectedRevision: "1" }),
  );
  expect(cleared.data).toMatchObject({ revision: "2", workspaceRevision: "2" });
  const final = await state(learner);
  expect(final).toMatchObject({
    enrollments: 1,
    reflections: 1,
    receipts: 3,
    answerRows: [{ body: "", revision: 2 }],
    quota: { text_bytes: 0, study_record_count: 1, enrollment_count: 1 },
    enrollmentRows: [
      { last_lesson_id: null, last_activity_at: null, navigation_revision: 0 },
    ],
  });
  expect(
    await sql(
      `select count(*) from public.lesson_progress where user_id='${learner.appId}';`,
    ),
  ).toBe("0");
  const receipts = await sql(
    `select jsonb_agg(result)::text from private.mutation_receipts where user_id='${learner.appId}';`,
  );
  expect(receipts).not.toContain("<script>");
  expect(receipts).not.toContain('"body"');
});
it("round-trips maximum UTF-8 and worst-case escaped bodies through the real Data API", async () => {
  const learner = await user();
  let revision = "0";
  for (const body of ["😀".repeat(50000), "\u0001".repeat(50000)]) {
    const result = await save(
      learner.client,
      command({ body, expectedRevision: revision }),
    );
    expect(result.ok).toBe(true);
    revision = result.data.revision;
    const read = await learner.client
      .from("reflection_answers")
      .select("body")
      .single();
    expect(read.error).toBeNull();
    expect(read.data?.body).toBe(body);
    expect((await state(learner)).quota.text_bytes).toBe(
      Buffer.byteLength(body, "utf8"),
    );
  }
  // Some JSON encoders escape non-BMP characters as two surrogate escapes (600 KB here).
  const session = await learner.client.auth.getSession();
  const input = command({
    body: "😀".repeat(50000),
    expectedRevision: revision,
  });
  const response = await fetch(`${url}/rest/v1/rpc/save_reflection`, {
    method: "POST",
    headers: {
      apikey: key!,
      authorization: `Bearer ${session.data.session!.access_token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ command: input }).replaceAll("😀", "\\ud83d\\ude00"),
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    ok: true,
    data: { revision: "3" },
  });
  expect(
    (await learner.client.from("reflection_answers").select("body").single())
      .data?.body,
  ).toBe(input.body);
});
it("rejects oversized text, malformed envelopes and unrepresentable Unicode without writes", async () => {
  const learner = await user();
  const before = await state(learner);
  for (const overrides of [
    { body: "a".repeat(50001) },
    { body: "😀".repeat(50001) },
    { body: null },
    { body: 1 },
    { itemId: null },
    { itemId: "invalid" },
    { needsReview: false },
    { versionId: published },
    { userId: learner.appId },
    { expectedRevision: 0 },
    { expectedRevision: "01" },
    { expectedRevision: "9223372036854775808" },
    { expectedWorkspaceEpoch: "-1" },
    { courseId: course.toUpperCase() },
  ])
    failure(await save(learner.client, command(overrides)), "INVALID_INPUT");
  for (const input of [null, [], {}, "invalid"])
    failure(await save(learner.client, input), "INVALID_INPUT");
  for (const field of Object.keys(command())) {
    const input: Record<string, unknown> = command();
    delete input[field];
    failure(await save(learner.client, input), "INVALID_INPUT");
  }
  for (const body of ["\u0000", "\ud800", "\udfff"]) {
    const result = await learner.client.rpc("save_reflection", {
      command: command({ body }),
    });
    expect(result.error).not.toBeNull(); // PostgreSQL rejects these before JSONB function entry.
    expect(result.data).toBeNull();
  }
  expect(await state(learner)).toEqual(before);
});
it("protects whole-record edits, checks epoch first and replays original metadata without text", async () => {
  const learner = await user();
  const input = command();
  const original = await save(learner.client, input);
  failure(await save(learner.client, command({ body: "stale" })), "CONFLICT");
  failure(
    await save(learner.client, { ...input, itemId: secondItem }),
    "IDEMPOTENCY_MISMATCH",
  );
  const newer = await save(
    learner.client,
    command({ expectedRevision: "1", body: "New private text" }),
  );
  expect(newer.ok).toBe(true);
  expect(await save(learner.client, input)).toMatchObject({
    ...original,
    requestId: expect.any(String),
    replayed: true,
  });
  failure(
    await save(learner.client, { ...input, body: "different" }),
    "IDEMPOTENCY_MISMATCH",
  );
  const { body, expectedRevision, itemId, ...start } = input;
  void itemId;
  void body;
  void expectedRevision;
  const cross = await learner.client.rpc("start_lesson", {
    command: { ...start, versionId: published },
  });
  expect(cross.error).toBeNull();
  failure(cross.data, "IDEMPOTENCY_MISMATCH");
  await sql(
    `update public.enrollments set workspace_epoch=9007199254740993 where user_id='${learner.appId}';`,
  );
  failure(await save(learner.client, command()), "WORKSPACE_CHANGED");
  expect(await save(learner.client, input)).toMatchObject({
    ok: true,
    replayed: true,
    workspaceChanged: true,
    currentWorkspaceEpoch: "9007199254740993",
    data: original.data,
  });
  const read = await learner.client
    .from("reflection_answers")
    .select("body")
    .single();
  expect(read.data?.body).toBe("New private text");
});
it("serializes retries and competing edits without double-counting bytes", async () => {
  const learner = await user();
  const input = command({ body: "😀" });
  const retries = await Promise.all(
    Array.from({ length: 6 }, () => save(learner.client, input)),
  );
  expect(retries.filter((r) => r.ok && !r.replayed)).toHaveLength(1);
  expect(retries.filter((r) => r.replayed)).toHaveLength(5);
  const edits = await Promise.all([
    save(learner.client, command({ body: "éé", expectedRevision: "1" })),
    save(learner.client, command({ body: "abc", expectedRevision: "1" })),
  ]);
  expect(edits.filter((r) => r.ok)).toHaveLength(1);
  failure(
    edits.find((r) => !r.ok),
    "CONFLICT",
  );
  const final = await state(learner);
  expect(final.reflections).toBe(1);
  expect(final.quota.study_record_count).toBe(1);
  expect(final.quota.text_bytes).toBe(
    Buffer.byteLength(final.answerRows[0].body, "utf8"),
  );
});
it.each([
  ["enrollment_count", 1000],
  ["study_record_count", 10000],
  ["text_bytes", 10485760],
])("rejects inserts at the %s quota", async (column, limit) => {
  const learner = await user();
  await sql(
    `update private.user_quotas set ${column}=${limit} where user_id='${learner.appId}';`,
  );
  const before = await state(learner);
  failure(await save(learner.client), "QUOTA_EXCEEDED");
  expect(await state(learner)).toEqual(before);
});
it("permits the exact byte limit and releases bytes on clearing without freeing the record", async () => {
  const learner = await user();
  await save(learner.client, command({ body: "é" }));
  await sql(
    `update private.user_quotas set text_bytes=10485759,study_record_count=10000,enrollment_count=1000 where user_id='${learner.appId}';`,
  );
  expect(
    (
      await save(
        learner.client,
        command({ body: "abc", expectedRevision: "1" }),
      )
    ).ok,
  ).toBe(true);
  expect((await state(learner)).quota.text_bytes).toBe(10485760);
  const before = await state(learner);
  failure(
    await save(
      learner.client,
      command({ body: "abcd", expectedRevision: "2" }),
    ),
    "QUOTA_EXCEEDED",
  );
  expect(await state(learner)).toEqual(before);
  expect(
    (await save(learner.client, command({ body: "", expectedRevision: "2" })))
      .ok,
  ).toBe(true);
  expect((await state(learner)).quota).toMatchObject({
    text_bytes: 10485757,
    study_record_count: 10000,
    enrollment_count: 1000,
  });
});
it("retains edition pins and private reflections after withdrawal while denying unknown/new content", async () => {
  const learner = await user();
  await save(learner.client);
  await sql(
    `update public.courses set active_version_id='${retained}' where id='${course}';`,
  );
  try {
    expect(
      (
        await save(
          learner.client,
          command({ body: "Old edition", expectedRevision: "1" }),
        )
      ).ok,
    ).toBe(true);
    expect((await state(learner)).enrollmentRows[0].pinned_version_id).toBe(
      published,
    );
    await sql(
      `update public.courses set visibility='withdrawn' where id='${course}';`,
    );
    expect(
      (
        await save(
          learner.client,
          command({ body: "Archived edit", expectedRevision: "2" }),
        )
      ).ok,
    ).toBe(true);
    const newcomer = await user();
    failure(await save(newcomer.client), "NOT_FOUND");
  } finally {
    await sql(
      `update public.courses set visibility='listed',active_version_id='${published}' where id='${course}';`,
    );
  }
  const newcomer = await user();
  for (const overrides of [
    { courseId: randomUUID() },
    { lessonId: randomUUID() },
    { lessonId: "e7000000-0000-4000-8000-000000000002" },
    { lessonId: "e7000000-0000-4000-8000-000000000003" },
  ])
    failure(await save(newcomer.client, command(overrides)), "NOT_FOUND");
});
it("isolates A/B/owner/anonymous reads and denies all direct browser writes", async () => {
  const learner = await user();
  const other = await user();
  await save(learner.client);
  await sql(
    `insert into private.platform_owner(id,user_id) values(1,'${other.appId}');`,
  );
  try {
    for (const client of [learner.client, other.client]) {
      const read = await client
        .from("reflection_answers")
        .select("user_id,body")
        .eq("user_id", learner.appId);
      expect(read.error).toBeNull();
      expect(read.data).toHaveLength(client === learner.client ? 1 : 0);
    }
    expect(
      (await guest.from("reflection_answers").select("body")).error?.code,
    ).toBe("42501");
    for (const client of [guest, other.client, learner.client]) {
      expect(
        (
          await client.from("reflection_answers").insert({
            user_id: learner.appId,
            course_id: course,
            lesson_id: lesson,
            item_id: item,
            body: "bypass",
          })
        ).error?.code,
      ).toBe("42501");
      expect(
        (
          await client
            .from("reflection_answers")
            .update({ body: "bypass" })
            .eq("user_id", learner.appId)
        ).error?.code,
      ).toBe("42501");
      expect(
        (
          await client
            .from("reflection_answers")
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
it("denies inactive and unlinked identities even on replay and preserves their reflections", async () => {
  const learner = await user();
  const input = command();
  await save(learner.client, input);
  await sql(
    `update public.profiles set account_state='deleting' where user_id='${learner.appId}';`,
  );
  failure(await save(learner.client, input), "FORBIDDEN");
  expect(
    (await learner.client.from("reflection_answers").select("body")).data,
  ).toEqual([]);
  await sql(
    `update public.profiles set account_state='active' where user_id='${learner.appId}';delete from private.auth_identities where user_id='${learner.appId}';`,
  );
  failure(await save(learner.client, input), "UNAUTHENTICATED");
  expect((await state(learner)).reflections).toBe(1);
});
it.each(["record", "workspace"])(
  "rejects %s revision overflow atomically but allows a no-op",
  async (counter) => {
    const learner = await user();
    await save(learner.client);
    const table = counter === "record" ? "reflection_answers" : "enrollments";
    const column = counter === "record" ? "revision" : "workspace_revision";
    await sql(
      `update public.${table} set ${column}=9223372036854775807 where user_id='${learner.appId}';`,
    );
    const revision = counter === "record" ? "9223372036854775807" : "1";
    const read = await learner.client
      .from("reflection_answers")
      .select("revision::text")
      .single();
    expect(read.error).toBeNull();
    expect(read.data?.revision).toBe(revision);
    const before = await state(learner);
    failure(
      await save(
        learner.client,
        command({ body: "changed", expectedRevision: revision }),
      ),
      "RETRYABLE_FAILURE",
    );
    expect(await state(learner)).toEqual(before);
    expect(
      (await save(learner.client, command({ expectedRevision: revision }))).ok,
    ).toBe(true);
  },
);
it("shares request/study budgets and commits rejected-attempt accounting", async () => {
  const learner = await user();
  const input = command();
  await save(learner.client, input);
  await sql(
    `update private.security_counters set tokens=0,updated_at=clock_timestamp()+interval '1 hour' where user_id='${learner.appId}' and action='study';`,
  );
  expect((await save(learner.client, input)).replayed).toBe(true);
  failure(
    await save(learner.client, command({ expectedRevision: "1" })),
    "RATE_LIMITED",
  );
  await sql(
    `update private.security_counters set tokens=0,updated_at=clock_timestamp()+interval '1 hour' where user_id='${learner.appId}' and action='request';`,
  );
  failure(await save(learner.client, input), "RATE_LIMITED");
  await sql(
    `update private.security_counters set tokens=10,updated_at=clock_timestamp()+interval '1 hour' where user_id='${learner.appId}';`,
  );
  failure(await save(learner.client), "CONFLICT");
  expect(
    await sql(
      `select string_agg(action||':'||tokens::integer,',' order by action) from private.security_counters where user_id='${learner.appId}';`,
    ),
  ).toBe("request:9,study:9");
});

it("binds answers to reflection items in the pinned snapshot with independent revisions", async () => {
  const learner = await user();
  for (const itemId of [
    randomUUID(),
    "a7000000-0000-4000-8000-000000000001",
    "a7000000-0000-4000-8000-000000000002",
    archivedItem,
    "a7000000-0000-4000-8000-000000000013",
    "a7000000-0000-4000-8000-000000000014",
    "a7000000-0000-4000-8000-000000000015",
  ])
    failure(await save(learner.client, command({ itemId })), "NOT_FOUND");
  expect((await state(learner)).enrollments).toBe(0);
  const first = await save(learner.client);
  const second = await save(
    learner.client,
    command({ itemId: secondItem, body: "Second answer" }),
  );
  expect(first.data).toMatchObject({ itemId: item, revision: "1" });
  expect(second.data).toMatchObject({
    itemId: secondItem,
    revision: "1",
    workspaceRevision: "2",
  });
  expect(
    (
      await save(
        learner.client,
        command({ expectedRevision: "1", body: "Edited first" }),
      )
    ).data,
  ).toMatchObject({ itemId: item, revision: "2", workspaceRevision: "3" });
  const read = await learner.client
    .from("reflection_answers")
    .select("body,revision::text")
    .eq("item_id", secondItem)
    .single();
  expect(read.data).toEqual({ body: "Second answer", revision: "1" });
});
it("keeps a removed prompt writable in its retained enrolled edition", async () => {
  const learner = await user();
  await sql(
    `update public.courses set active_version_id='${retained}' where id='${course}';`,
  );
  try {
    expect(
      (await save(learner.client, command({ itemId: archivedItem }))).ok,
    ).toBe(true);
    await sql(
      `update public.courses set active_version_id='${published}' where id='${course}';`,
    );
    expect(
      (
        await save(
          learner.client,
          command({
            itemId: archivedItem,
            expectedRevision: "1",
            body: "Retained answer",
          }),
        )
      ).ok,
    ).toBe(true);
    expect((await state(learner)).enrollmentRows[0].pinned_version_id).toBe(
      retained,
    );
  } finally {
    await sql(
      `update public.courses set active_version_id='${published}' where id='${course}';`,
    );
  }
});

it("uses the browser transport for one private reflection without mixing prompts", async () => {
  const { studyHttp } = await import("../helpers/study-http.js");
  const { readStudyText, writeStudyText } =
    await import("../../../frontend/src/infrastructure/http/study-text.js");
  const { SaveReflectionCommandSchema } =
    await import("../../../shared/contracts/lesson-reflections.js");
  const learner = await user(),
    other = await user();
  const http = await studyHttp(learner.client),
    second = await studyHttp(other.client);
  const scope = {
    environment: http.base,
    accountId: learner.appId,
    courseId: course,
    lessonId: lesson,
    kind: "reflection" as const,
    itemId: item,
  };
  const signal = new AbortController().signal;
  try {
    expect((await readStudyText(http.request, scope, signal)).note).toBeNull();
    const input = SaveReflectionCommandSchema.parse(
      command({ body: "First answer\n😀" }),
    );
    await writeStudyText(http.request, scope, input, signal);
    await writeStudyText(http.request, scope, input, signal);
    expect(
      (await readStudyText(http.request, scope, signal)).note,
    ).toMatchObject({ body: "First answer\n😀", revision: "1" });
    expect(
      (
        await readStudyText(
          http.request,
          { ...scope, itemId: secondItem },
          signal,
        )
      ).note,
    ).toBeNull();
    expect(
      (
        await readStudyText(
          second.request,
          { ...scope, accountId: other.appId },
          signal,
        )
      ).note,
    ).toBeNull();
    await expect(
      writeStudyText(
        http.request,
        scope,
        SaveReflectionCommandSchema.parse(command({ body: "stale" })),
        signal,
      ),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    const invalid = await http.request(
      learner.appId,
      `/api/v1/lessons/reflection?courseId=${course}&lessonId=${lesson}`,
    );
    expect(invalid.status).toBe(400);
  } finally {
    await http.close();
    await second.close();
  }
});
