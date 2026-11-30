import { once } from "node:events";
import { sql } from "../helpers/local-database.js";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { SetChecklistResultSchema } from "../../../shared/contracts/checklist-answers.js";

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
const course = "c9000000-0000-4000-8000-000000000001";
const withdrawn = "c9000000-0000-4000-8000-000000000002";
const published = "d9000000-0000-4000-8000-000000000001";
const retained = "d9000000-0000-4000-8000-000000000004";
const lesson = "e9000000-0000-4000-8000-000000000001";
const item = "a9000000-0000-4000-8000-000000000010";
const secondItem = "a9000000-0000-4000-8000-000000000011";
const archivedItem = "a9000000-0000-4000-8000-000000000012";
type Learner = { client: SupabaseClient; appId: string; subject: string };
const users: Learner[] = [];
async function user(): Promise<Learner> {
  const email = `checklists-${randomUUID()}@example.test`;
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
    schemaVersion: 1 as const,
    mutationId: randomUUID(),
    courseId: course,
    expectedWorkspaceEpoch: "0",
    expectedRevision: "0",
    checked: false,
    lessonId: lesson,
    itemId: item,
    ...overrides,
  };
}
async function save(client: SupabaseClient, input: unknown = command()) {
  const result = await client.rpc("set_checklist", { command: input });
  expect(result.error).toBeNull();
  SetChecklistResultSchema.parse(result.data);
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
    .replaceAll("1000000-", "9000000-")
    .replaceAll("fixture-course", "checklists-fixture-course")
    .replaceAll("withdrawn-fixture", "checklists-withdrawn-fixture")
    .replaceAll("former-fixture", "checklists-former-fixture");
  const checklistSeed = `
    insert into public.item_identities(course_id,lesson_id,item_id,kind) values
      ('${course}','${lesson}','${item}','checklist'),
      ('${course}','${lesson}','${secondItem}','checklist'),
      ('${course}','${lesson}','${archivedItem}','checklist'),
      ('${withdrawn}','e9000000-0000-4000-8000-000000000002','a9000000-0000-4000-8000-000000000013','checklist'),
      ('${course}','e9000000-0000-4000-8000-000000000003','a9000000-0000-4000-8000-000000000014','checklist'),
      ('${course}','${lesson}','a9000000-0000-4000-8000-000000000015','reflection');
    insert into public.item_versions(version_id,course_id,lesson_id,item_id,kind,label,position)
      select v.id,'${course}','${lesson}',i.item_id,'checklist','Synthetic checklist',i.position
      from public.course_versions v cross join (values ('${item}'::uuid,0),('${secondItem}'::uuid,1),('${archivedItem}'::uuid,2)) i(item_id,position)
      where v.course_id='${course}' and (i.item_id <> '${archivedItem}'::uuid or v.id='${retained}');
  `;
  await sql(
    `begin; ${seed.replace(" update public.course_versions set state='ready'", checklistSeed + " update public.course_versions set state='ready'")} commit;`,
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

it("exposes set_checklist but denies anonymous calls", async () => {
  const result = await guest.rpc("set_checklist", { command: command() });
  expect(result.error?.code).toBe("42501");
});
it("stores false explicitly, toggles one item, and preserves no-op metadata", async () => {
  const learner = await user();
  const first = await save(learner.client);
  expect(first).toMatchObject({
    ok: true,
    data: {
      itemId: item,
      checked: false,
      revision: "1",
      workspaceRevision: "1",
    },
  });
  expect(
    (await save(learner.client, command({ expectedRevision: "1" }))).data,
  ).toEqual(first.data);
  expect(
    (
      await save(
        learner.client,
        command({ expectedRevision: "1", checked: true }),
      )
    ).data,
  ).toMatchObject({ checked: true, revision: "2", workspaceRevision: "2" });
  expect(
    (
      await save(
        learner.client,
        command({ expectedRevision: "2", checked: false }),
      )
    ).data,
  ).toMatchObject({ checked: false, revision: "3", workspaceRevision: "3" });
  const read = await learner.client
    .from("checklist_answers")
    .select("checked,revision::text")
    .single();
  expect(read.error).toBeNull();
  expect(read.data).toEqual({ checked: false, revision: "3" });
  expect(await state(learner)).toMatchObject({
    checklists: 1,
    quota: { study_record_count: 1, text_bytes: 0, enrollment_count: 1 },
    enrollmentRows: [
      { last_lesson_id: null, last_activity_at: null, navigation_revision: 0 },
    ],
  });
  expect(
    await sql(
      `select count(*) from public.lesson_progress where user_id='${learner.appId}';`,
    ),
  ).toBe("0");
});
it("rejects malformed commands and whole-checklist replacement", async () => {
  const learner = await user();
  const before = await state(learner);
  for (const overrides of [
    { checked: null },
    { checked: "true" },
    { checked: 1 },
    { body: "text" },
    { needsReview: false },
    { items: [] },
    { itemId: null },
    { itemId: "bad" },
    { userId: learner.appId },
    { versionId: published },
    { expectedRevision: 0 },
    { expectedRevision: "01" },
    { expectedRevision: "9223372036854775808" },
    { expectedWorkspaceEpoch: "-1" },
  ])
    failure(await save(learner.client, command(overrides)), "INVALID_INPUT");
  for (const input of [null, [], {}, "invalid"])
    failure(await save(learner.client, input), "INVALID_INPUT");
  for (const field of Object.keys(command())) {
    const input: Record<string, unknown> = command();
    delete input[field];
    failure(await save(learner.client, input), "INVALID_INPUT");
  }
  expect(await state(learner)).toEqual(before);
});
it("binds checklist kind, course, lesson and enrolled snapshot", async () => {
  const learner = await user();
  for (const itemId of [
    randomUUID(),
    "a9000000-0000-4000-8000-000000000001",
    "a9000000-0000-4000-8000-000000000013",
    "a9000000-0000-4000-8000-000000000014",
    "a9000000-0000-4000-8000-000000000015",
    archivedItem,
  ])
    failure(await save(learner.client, command({ itemId })), "NOT_FOUND");
  for (const overrides of [
    { courseId: randomUUID() },
    { lessonId: randomUUID() },
    { lessonId: "e9000000-0000-4000-8000-000000000002" },
  ])
    failure(await save(learner.client, command(overrides)), "NOT_FOUND");
  expect((await state(learner)).enrollments).toBe(0);
});
it("persists independent concurrent items with separate revisions", async () => {
  const learner = await user();
  const results = await Promise.all([
    save(learner.client, command({ checked: true })),
    save(learner.client, command({ itemId: secondItem, checked: false })),
  ]);
  expect(results.every((r) => r.ok)).toBe(true);
  expect(results.map((r) => r.data.revision)).toEqual(["1", "1"]);
  expect(
    (
      await save(
        learner.client,
        command({ expectedRevision: "1", checked: false }),
      )
    ).data.revision,
  ).toBe("2");
  const other = await learner.client
    .from("checklist_answers")
    .select("checked,revision::text")
    .eq("item_id", secondItem)
    .single();
  expect(other.data).toEqual({ checked: false, revision: "1" });
  expect((await state(learner)).quota).toMatchObject({
    study_record_count: 2,
    text_bytes: 0,
    enrollment_count: 1,
  });
});
it("serializes retries and competing edits to the same item", async () => {
  const learner = await user();
  const input = command();
  const retries = await Promise.all(
    Array.from({ length: 6 }, () => save(learner.client, input)),
  );
  expect(retries.filter((r) => r.ok && !r.replayed)).toHaveLength(1);
  expect(retries.filter((r) => r.replayed)).toHaveLength(5);
  const edits = await Promise.all([
    save(learner.client, command({ expectedRevision: "1", checked: true })),
    save(learner.client, command({ expectedRevision: "1", checked: true })),
  ]);
  expect(edits.filter((r) => r.ok)).toHaveLength(1);
  failure(
    edits.find((r) => !r.ok),
    "CONFLICT",
  );
  expect((await state(learner)).quota.study_record_count).toBe(1);
});
it("replays original checked state, binds item/operation and checks epoch before CAS", async () => {
  const learner = await user();
  const input = command();
  const original = await save(learner.client, input);
  await save(learner.client, command({ expectedRevision: "1", checked: true }));
  expect(await save(learner.client, input)).toMatchObject({
    ok: true,
    replayed: true,
    data: original.data,
  });
  failure(
    await save(learner.client, { ...input, checked: true }),
    "IDEMPOTENCY_MISMATCH",
  );
  failure(
    await save(learner.client, { ...input, itemId: secondItem }),
    "IDEMPOTENCY_MISMATCH",
  );
  const { checked, itemId, ...note } = input;
  void checked;
  void itemId;
  const cross = await learner.client.rpc("save_note", {
    command: { ...note, body: "text" },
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
  expect(
    (await learner.client.from("checklist_answers").select("checked").single())
      .data?.checked,
  ).toBe(true);
});
it.each([
  ["enrollment_count", 1000],
  ["study_record_count", 10000],
])("rejects new records at the %s limit", async (column, limit) => {
  const learner = await user();
  await sql(
    `update private.user_quotas set ${column}=${limit} where user_id='${learner.appId}';`,
  );
  const before = await state(learner);
  failure(await save(learner.client), "QUOTA_EXCEEDED");
  expect(await state(learner)).toEqual(before);
});
it("edits existing answers at record capacity without touching text quota or completion", async () => {
  const learner = await user();
  await save(learner.client);
  const { checked, itemId, ...progress } = command();
  void checked;
  void itemId;
  const completed = await learner.client.rpc("set_lesson_status", {
    command: { ...progress, versionId: published, status: "completed" },
  });
  expect(completed.error).toBeNull();
  expect(completed.data.ok).toBe(true);
  const before = await learner.client
    .from("lesson_progress")
    .select("*")
    .single();
  expect(before.error).toBeNull();
  await sql(
    `update private.user_quotas set study_record_count=10000,text_bytes=10485760,enrollment_count=1000 where user_id='${learner.appId}';`,
  );
  expect(
    (
      await save(
        learner.client,
        command({ checked: true, expectedRevision: "1" }),
      )
    ).ok,
  ).toBe(true);
  expect(
    (
      await save(
        learner.client,
        command({ checked: false, expectedRevision: "2" }),
      )
    ).ok,
  ).toBe(true);
  expect((await state(learner)).quota).toMatchObject({
    study_record_count: 10000,
    text_bytes: 10485760,
    enrollment_count: 1000,
  });
  expect(
    (await learner.client.from("lesson_progress").select("*").single()).data,
  ).toEqual(before.data);
});
it("retains removed items in the enrolled edition and private edits after withdrawal", async () => {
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
            checked: true,
          }),
        )
      ).ok,
    ).toBe(true);
    expect((await state(learner)).enrollmentRows[0].pinned_version_id).toBe(
      retained,
    );
    await sql(
      `update public.courses set visibility='withdrawn' where id='${course}';`,
    );
    expect(
      (
        await save(
          learner.client,
          command({
            itemId: archivedItem,
            expectedRevision: "2",
            checked: false,
          }),
        )
      ).ok,
    ).toBe(true);
    failure(
      await save(learner.client, command({ itemId: secondItem })),
      "NOT_FOUND",
    );
    const newcomer = await user();
    failure(await save(newcomer.client), "NOT_FOUND");
  } finally {
    await sql(
      `update public.courses set visibility='listed',active_version_id='${published}' where id='${course}';`,
    );
  }
});
it("isolates learner/owner/anonymous reads and denies direct writes", async () => {
  const learner = await user();
  const other = await user();
  await save(learner.client);
  await sql(
    `insert into private.platform_owner(id,user_id) values(1,'${other.appId}');`,
  );
  try {
    for (const client of [learner.client, other.client]) {
      const read = await client
        .from("checklist_answers")
        .select("checked")
        .eq("user_id", learner.appId);
      expect(read.error).toBeNull();
      expect(read.data).toHaveLength(client === learner.client ? 1 : 0);
    }
    expect(
      (await guest.from("checklist_answers").select("checked")).error?.code,
    ).toBe("42501");
    for (const client of [guest, learner.client, other.client]) {
      expect(
        (
          await client.from("checklist_answers").insert({
            user_id: learner.appId,
            course_id: course,
            lesson_id: lesson,
            item_id: item,
            checked: true,
          })
        ).error?.code,
      ).toBe("42501");
      expect(
        (
          await client
            .from("checklist_answers")
            .update({ checked: true })
            .eq("user_id", learner.appId)
        ).error?.code,
      ).toBe("42501");
      expect(
        (
          await client
            .from("checklist_answers")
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
it("denies inactive/unlinked actors including replay while retaining their records", async () => {
  const learner = await user();
  const input = command();
  await save(learner.client, input);
  await sql(
    `update public.profiles set account_state='deleting' where user_id='${learner.appId}';`,
  );
  failure(await save(learner.client, input), "FORBIDDEN");
  expect(
    (await learner.client.from("checklist_answers").select("checked")).data,
  ).toEqual([]);
  await sql(
    `update public.profiles set account_state='active' where user_id='${learner.appId}';delete from private.auth_identities where user_id='${learner.appId}';`,
  );
  failure(await save(learner.client, input), "UNAUTHENTICATED");
  expect((await state(learner)).checklists).toBe(1);
});
it.each(["record", "workspace"])(
  "rejects %s overflow atomically but permits no-op",
  async (counter) => {
    const learner = await user();
    await save(learner.client);
    const table = counter === "record" ? "checklist_answers" : "enrollments";
    const column = counter === "record" ? "revision" : "workspace_revision";
    await sql(
      `update public.${table} set ${column}=9223372036854775807 where user_id='${learner.appId}';`,
    );
    const expectedRevision = counter === "record" ? "9223372036854775807" : "1";
    const before = await state(learner);
    failure(
      await save(learner.client, command({ expectedRevision, checked: true })),
      "RETRYABLE_FAILURE",
    );
    expect(await state(learner)).toEqual(before);
    expect((await save(learner.client, command({ expectedRevision }))).ok).toBe(
      true,
    );
    const read = await learner.client
      .from("checklist_answers")
      .select("revision::text")
      .single();
    expect(read.data?.revision).toBe(expectedRevision);
  },
);
it("shares request/study budgets and retains rejected-attempt accounting", async () => {
  const learner = await user();
  const input = command();
  await save(learner.client, input);
  await sql(
    `update private.security_counters set tokens=0,updated_at=clock_timestamp()+interval '1 hour' where user_id='${learner.appId}' and action='study';`,
  );
  expect((await save(learner.client, input)).replayed).toBe(true);
  failure(await save(learner.client, command()), "RATE_LIMITED");
  await sql(
    `update private.security_counters set tokens=0,updated_at=clock_timestamp()+interval '1 hour' where user_id='${learner.appId}' and action='request';`,
  );
  failure(await save(learner.client, input), "RATE_LIMITED");
  await sql(
    `update private.security_counters set tokens=10,updated_at=clock_timestamp()+interval '1 hour' where user_id='${learner.appId}';`,
  );
  failure(await save(learner.client, command()), "CONFLICT");
  expect(
    await sql(
      `select string_agg(action||':'||tokens::integer,',' order by action) from private.security_counters where user_id='${learner.appId}';`,
    ),
  ).toBe("request:9,study:9");
});

it("reads and writes checklist answers through the real browser HTTP boundary with private isolation", async () => {
  const { createServer } = await import("node:http");
  const { createApplicationHandler } = await import("../../src/composition.js");
  const { loadServerConfig } = await import("../../src/config.js");
  const { readChecklists, writeChecklist } =
    await import("../../../frontend/src/infrastructure/http/checklists.js");
  const first = await user(),
    second = await user();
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
  const address = server.address();
  if (!address || typeof address === "string") throw Error("No server");
  const base = `http://127.0.0.1:${address.port}`;
  const request = async (_id: string, path: string, init?: RequestInit) =>
    fetch(base + path, {
      ...init,
      headers: {
        ...Object.fromEntries(new Headers(init?.headers)),
        Authorization: `Bearer ${(await first.client.auth.getSession()).data.session!.access_token}`,
      },
    });
  try {
    const signal = new AbortController().signal;
    const query = { courseId: course, lessonId: lesson };
    expect(
      (await readChecklists(request, first.appId, query, signal)).answers,
    ).toEqual([]);
    const input = command({ checked: true });
    await writeChecklist(request, first.appId, input, signal);
    await writeChecklist(request, first.appId, input, signal);
    const snapshot = await readChecklists(request, first.appId, query, signal);
    expect(snapshot.answers).toMatchObject([
      { itemId: item, checked: true, revision: "1" },
    ]);
    expect(snapshot.workspace.versionId).toBe(published);
    const other = await fetch(
      `${base}/api/v1/lessons/checklists?${new URLSearchParams(query)}`,
      {
        headers: {
          Authorization: `Bearer ${(await second.client.auth.getSession()).data.session!.access_token}`,
        },
      },
    );
    expect((await other.json()).answers).toEqual([]);
    await expect(
      writeChecklist(request, first.appId, command({ checked: false }), signal),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    for (const path of ["checklists", "checklist"]) {
      const response = await fetch(`${base}/api/v1/lessons/${path}`, {
        method: path === "checklist" ? "POST" : "GET",
      });
      expect(response.status).toBe(401);
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
    const invalid = await request(
      first.appId,
      `/api/v1/lessons/checklists?${new URLSearchParams(query)}&userId=${second.appId}`,
    );
    expect(invalid.status).toBe(400);
    const malformed = await request(first.appId, "/api/v1/lessons/checklist", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    expect(malformed.status).toBe(400);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
