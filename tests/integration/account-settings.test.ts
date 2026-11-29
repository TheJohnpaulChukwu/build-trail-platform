import { afterAll, beforeAll, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { AccountContextSchema } from "../../src/contracts/identity.js";
import {
  SavePreferencesResultSchema,
  SaveProfileNameResultSchema,
} from "../../src/contracts/account-settings.js";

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
const course = "cb000000-0000-4000-8000-000000000001";
const withdrawn = "cb000000-0000-4000-8000-000000000002";
const published = "db000000-0000-4000-8000-000000000001";
const lesson = "eb000000-0000-4000-8000-000000000001";
type Learner = { client: SupabaseClient; appId: string; subject: string };
const users: Learner[] = [];
async function user(): Promise<Learner> {
  const email = `settings-${randomUUID()}@example.test`;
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
function preferences(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    mutationId: randomUUID(),
    expectedRevision: "0",
    patch: { theme: "dark" },
    ...overrides,
  };
}
function name(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    mutationId: randomUUID(),
    displayName: "Synthetic learner",
    ...overrides,
  };
}
async function save(client: SupabaseClient, operation: string, input: unknown) {
  const result = await client.rpc(operation, { command: input });
  expect(result.error).toBeNull();

  (operation === "save_preferences"
    ? SavePreferencesResultSchema
    : SaveProfileNameResultSchema
  ).parse(result.data);
  return result.data;
}
async function state(fixture: Learner) {
  return JSON.parse(
    await sql(`select jsonb_build_object(
    'profile',(select to_jsonb(p) from public.profiles p where user_id='${fixture.appId}'),
    'preferences',(select to_jsonb(p) from public.user_preferences p where user_id='${fixture.appId}'),
    'quota',(select to_jsonb(q) from private.user_quotas q where user_id='${fixture.appId}'),
    'receipts',(select count(*) from private.mutation_receipts where user_id='${fixture.appId}')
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
    .replaceAll("1000000-", "b000000-")
    .replaceAll("fixture-course", "settings-fixture-course")
    .replaceAll("withdrawn-fixture", "settings-withdrawn-fixture")
    .replaceAll("former-fixture", "settings-former-fixture");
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

it("exposes both account save RPCs but denies anonymous calls", async () => {
  const results = await Promise.all([
    guest.rpc("save_preferences", { command: preferences() }),
    guest.rpc("save_profile_name", { command: name() }),
  ]);
  expect(results.map((r) => r.error?.code)).toEqual(["42501", "42501"]);
});
it("creates preferences from defaults, patches only selected fields and preserves no-op metadata", async () => {
  const learner = await user();
  expect(
    (await learner.client.rpc("account_context")).data.account.preferences,
  ).toEqual({
    theme: "system",
    readingSize: "normal",
    readingFont: "mono",
    focus: false,
    revision: "0",
  });
  const first = await save(
    learner.client,
    "save_preferences",
    preferences({ patch: { focus: false } }),
  );
  expect(first).toMatchObject({
    ok: true,
    data: {
      theme: "system",
      readingSize: "normal",
      readingFont: "mono",
      focus: false,
      revision: "1",
      updatedAt: expect.any(String),
    },
  });
  const changed = await save(
    learner.client,
    "save_preferences",
    preferences({
      expectedRevision: "1",
      patch: {
        theme: "dark",
        readingSize: "extra_large",
        readingFont: "proportional",
      },
    }),
  );
  expect(changed).toMatchObject({
    ok: true,
    data: {
      theme: "dark",
      readingSize: "extra_large",
      readingFont: "proportional",
      focus: false,
      revision: "2",
    },
  });
  expect(
    (
      await save(
        learner.client,
        "save_preferences",
        preferences({ expectedRevision: "2", patch: { theme: "dark" } }),
      )
    ).data,
  ).toEqual(changed.data);
  failure(
    await save(
      learner.client,
      "save_preferences",
      preferences({ expectedRevision: "1" }),
    ),
    "CONFLICT",
  );
  expect(
    (await learner.client.rpc("account_context")).data.account.preferences,
  ).toEqual({
    theme: "dark",
    readingSize: "extra_large",
    readingFont: "proportional",
    focus: false,
    revision: "2",
  });
});
it("preserves exact names, supports empty/null and 100 Unicode code points", async () => {
  const learner = await user();
  for (const displayName of [
    "  Synthetic learner  ",
    "😀".repeat(100),
    "",
    null,
  ]) {
    const saved = await save(
      learner.client,
      "save_profile_name",
      name({ displayName }),
    );
    expect(saved).toMatchObject({
      ok: true,
      data: { updatedAt: expect.any(String) },
    });
    const read = await learner.client.rpc("account_context");
    expect(read.data.account.displayName).toBe(displayName);
    AccountContextSchema.parse(read.data.account);
    const noOp = await save(
      learner.client,
      "save_profile_name",
      name({ displayName }),
    );
    expect(noOp.data).toEqual(saved.data);
  }
  expect((await state(learner)).preferences).toBeNull();
});
it("rejects malformed/forged fields without changing account state", async () => {
  const learner = await user();
  const before = await state(learner);
  for (const extra of [
    { patch: {} },
    { patch: null },
    { patch: [] },
    { patch: { theme: "blue" } },
    { patch: { focus: "true" } },
    { patch: { readingSize: "huge" } },
    { patch: { readingFont: "serif" } },
    { patch: { theme: null } },
    { patch: { userId: learner.appId } },
    { expectedRevision: 0 },
    { expectedRevision: "01" },
    { expectedRevision: "9223372036854775808" },
    { courseId: course },
    { expectedWorkspaceEpoch: "0" },
  ])
    failure(
      await save(learner.client, "save_preferences", preferences(extra)),
      "INVALID_INPUT",
    );
  for (const extra of [
    { displayName: 2 },
    { displayName: "😀".repeat(101) },
    { userId: learner.appId },
    { accountState: "active" },
    { isOwner: true },
    { role: "owner" },
    { expectedRevision: "0" },
    { displayName: undefined },
  ])
    failure(
      await save(learner.client, "save_profile_name", name(extra)),
      "INVALID_INPUT",
    );
  expect(await state(learner)).toEqual(before);
});
it("rejects missing envelope fields and invalid JSON shapes", async () => {
  for (const [operation, input] of [
    ["save_preferences", preferences()],
    ["save_profile_name", name()],
  ] as const) {
    const learner = await user();
    for (const field of Object.keys(input)) {
      const missing: Record<string, unknown> = { ...input };
      delete missing[field];
      failure(await save(learner.client, operation, missing), "INVALID_INPUT");
    }
    for (const invalid of [
      null,
      [],
      {},
      false,
      "text",
      { ...input, schemaVersion: "1" },
      { ...input, mutationId: "not-uuid" },
    ])
      failure(await save(learner.client, operation, invalid), "INVALID_INPUT");
  }
});
it("replays original results after newer changes and rejects mutation reuse across operations", async () => {
  const learner = await user();
  const pref = preferences();
  const first = await save(learner.client, "save_preferences", pref);
  await save(
    learner.client,
    "save_preferences",
    preferences({ expectedRevision: "1", patch: { theme: "light" } }),
  );
  const replay = await save(learner.client, "save_preferences", pref);
  expect(replay).toMatchObject({ ok: true, replayed: true, data: first.data });
  expect(replay.requestId).not.toBe(first.requestId);
  failure(
    await save(learner.client, "save_preferences", {
      ...pref,
      patch: { focus: true },
    }),
    "IDEMPOTENCY_MISMATCH",
  );
  failure(
    await save(
      learner.client,
      "save_profile_name",
      name({ mutationId: pref.mutationId }),
    ),
    "IDEMPOTENCY_MISMATCH",
  );
  const input = name();
  const named = await save(learner.client, "save_profile_name", input);
  await save(
    learner.client,
    "save_profile_name",
    name({ displayName: "Later synthetic name" }),
  );
  expect(await save(learner.client, "save_profile_name", input)).toMatchObject({
    ok: true,
    replayed: true,
    data: named.data,
  });
  expect((await state(learner)).profile.display_name).toBe(
    "Later synthetic name",
  );
  failure(
    await save(learner.client, "save_profile_name", {
      ...input,
      displayName: null,
    }),
    "IDEMPOTENCY_MISMATCH",
  );
  const receipts = await sql(
    `select jsonb_agg(to_jsonb(r))::text from private.mutation_receipts r where user_id='${learner.appId}';`,
  );
  expect(receipts).not.toContain("Synthetic learner");
  expect(receipts).not.toContain("Later synthetic name");
  expect(receipts).not.toContain("displayName");
});
it("preserves all workspace data and permits account settings at every storage quota", async () => {
  const learner = await user();
  const start = await learner.client.rpc("start_lesson", {
    command: {
      schemaVersion: 1,
      mutationId: randomUUID(),
      courseId: course,
      versionId: published,
      lessonId: lesson,
      expectedWorkspaceEpoch: "0",
    },
  });
  expect(start.data.ok).toBe(true);
  await sql(
    `update private.user_quotas set text_bytes=10485760,study_record_count=10000,enrollment_count=1000 where user_id='${learner.appId}';`,
  );
  const snapshot = () =>
    sql(
      `select jsonb_build_object('enrollments',(select jsonb_agg(to_jsonb(e)) from public.enrollments e where user_id='${learner.appId}'),'progress',(select jsonb_agg(to_jsonb(p)) from public.lesson_progress p where user_id='${learner.appId}'),'quota',(select to_jsonb(q) from private.user_quotas q where user_id='${learner.appId}'))::text;`,
    );
  const before = await snapshot();
  expect(
    (await save(learner.client, "save_preferences", preferences())).ok,
  ).toBe(true);
  expect((await save(learner.client, "save_profile_name", name())).ok).toBe(
    true,
  );
  expect(await snapshot()).toBe(before);
});
it("fails preference overflow atomically but permits no-ops at the maximum revision", async () => {
  const learner = await user();
  await save(learner.client, "save_preferences", preferences());
  await sql(
    `update public.user_preferences set revision=9223372036854775807 where user_id='${learner.appId}';`,
  );
  const before = await state(learner);
  failure(
    await save(
      learner.client,
      "save_preferences",
      preferences({
        expectedRevision: "9223372036854775807",
        patch: { focus: true },
      }),
    ),
    "RETRYABLE_FAILURE",
  );
  expect(await state(learner)).toEqual(before);
  expect(
    (
      await save(
        learner.client,
        "save_preferences",
        preferences({ expectedRevision: "9223372036854775807" }),
      )
    ).data.revision,
  ).toBe("9223372036854775807");
});
it("isolates self reads, denies direct writes and gives owners no bypass", async () => {
  const learner = await user();
  const owner = await user();
  await save(learner.client, "save_preferences", preferences());
  await save(learner.client, "save_profile_name", name());
  await sql(
    `insert into private.platform_owner(id,user_id) values(1,'${owner.appId}');`,
  );
  for (const client of [guest, owner.client])
    for (const table of ["profiles", "user_preferences"])
      expect(
        (
          await client
            .from(table)
            .select("user_id")
            .eq("user_id", learner.appId)
        ).data ?? [],
      ).toEqual([]);
  for (const table of ["profiles", "user_preferences"]) {
    expect(
      (await learner.client.from(table).insert({ user_id: learner.appId }))
        .error,
    ).not.toBeNull();
    expect(
      (
        await learner.client
          .from(table)
          .update(
            table === "profiles" ? { display_name: "forged" } : { focus: true },
          )
          .eq("user_id", learner.appId)
      ).error,
    ).not.toBeNull();
    expect(
      (await learner.client.from(table).delete().eq("user_id", learner.appId))
        .error,
    ).not.toBeNull();
  }
});
it("denies inactive/missing accounts even on replay and retains data after provider unlink", async () => {
  const learner = await user();
  const pref = preferences();
  const profile = name();
  await save(learner.client, "save_preferences", pref);
  await save(learner.client, "save_profile_name", profile);
  await sql(
    `update public.profiles set account_state='deleting' where user_id='${learner.appId}';`,
  );
  for (const [op, input] of [
    ["save_preferences", pref],
    ["save_profile_name", profile],
  ] as const)
    failure(await save(learner.client, op, input), "FORBIDDEN");
  await sql(
    `update public.profiles set account_state='active' where user_id='${learner.appId}';delete from private.auth_identities where user_id='${learner.appId}';`,
  );
  for (const [op, input] of [
    ["save_preferences", pref],
    ["save_profile_name", profile],
  ] as const)
    failure(await save(learner.client, op, input), "UNAUTHENTICATED");
  expect((await state(learner)).preferences.theme).toBe("dark");
  await sql(`delete from private.app_users where id='${learner.appId}';`);
  expect((await state(learner)).preferences).toBeNull();
  expect((await state(learner)).profile).toBeNull();
  expect((await state(learner)).receipts).toBe(0);
});
it("fails closed on missing quota or profile without recreating them", async () => {
  for (const table of ["private.user_quotas", "public.profiles"]) {
    const learner = await user();
    await sql(`delete from ${table} where user_id='${learner.appId}';`);
    failure(
      await save(learner.client, "save_preferences", preferences()),
      "FORBIDDEN",
    );
    failure(
      await save(learner.client, "save_profile_name", name()),
      "FORBIDDEN",
    );
    expect(
      await sql(
        `select count(*) from ${table} where user_id='${learner.appId}';`,
      ),
    ).toBe("0");
  }
});
it("shares study/request budgets and allows successful receipt replay at study capacity", async () => {
  for (const [operation, input] of [
    ["save_preferences", preferences()],
    ["save_profile_name", name()],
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
it("rejects text PostgreSQL cannot represent before any settings change", async () => {
  const learner = await user();
  const before = await state(learner);
  for (const displayName of ["invalid\u0000name", "\uD800"]) {
    const result = await learner.client.rpc("save_profile_name", {
      command: name({ displayName }),
    });
    expect(result.error).not.toBeNull();
  }
  expect(await state(learner)).toEqual(before);
});
it("expires receipts without bypassing preference CAS or reusing old name acknowledgements", async () => {
  const learner = await user();
  const pref = preferences();
  const profile = name();
  await save(learner.client, "save_preferences", pref);
  const first = await save(learner.client, "save_profile_name", profile);
  await save(
    learner.client,
    "save_profile_name",
    name({ displayName: "Later synthetic value" }),
  );
  await sql(
    `update private.mutation_receipts set created_at=created_at-interval '8 days',expires_at=expires_at-interval '8 days' where user_id='${learner.appId}';`,
  );
  failure(await save(learner.client, "save_preferences", pref), "CONFLICT");
  const renewed = await save(learner.client, "save_profile_name", profile);
  expect(renewed).toMatchObject({ ok: true, replayed: false });
  expect(renewed.data.updatedAt).not.toBe(first.data.updatedAt);
  expect((await state(learner)).profile.display_name).toBe(profile.displayName);
  expect((await state(learner)).receipts).toBe(1);
});
