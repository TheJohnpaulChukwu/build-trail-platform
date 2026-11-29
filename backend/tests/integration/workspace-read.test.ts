import { WorkspaceDescriptorSchema } from "../../../shared/contracts/workspace-read.js";
import { sql } from "../helpers/local-database.js";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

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
const course = "cc000000-0000-4000-8000-000000000001";
const withdrawn = "cc000000-0000-4000-8000-000000000002";
const published = "dc000000-0000-4000-8000-000000000001";
const retained = "dc000000-0000-4000-8000-000000000004";
type Learner = { client: SupabaseClient; appId: string; subject: string };
const users: Learner[] = [];
let learner: Learner;
let other: Learner;
let owner: Learner;
let ownerAssigned = false;
async function user(): Promise<Learner> {
  const email = `enrollment-${randomUUID()}@example.test`;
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
beforeAll(async () => {
  learner = await user();
  other = await user();
  owner = await user();
  await sql(
    `insert into private.platform_owner(id,user_id) values (1,'${owner.appId}');`,
  );
  ownerAssigned = true;
  const seed = readFileSync(
    "database/supabase/tests/database/fixtures/content.inc",
    "utf8",
  )
    .replaceAll("1000000-", "c000000-")
    .replaceAll("fixture-course", "workspace-read-fixture-course")
    .replaceAll("withdrawn-fixture", "workspace-read-withdrawn-fixture")
    .replaceAll("former-fixture", "workspace-read-former-fixture");
  await sql(`begin; ${seed}
    insert into public.enrollments(user_id,course_id,pinned_version_id) values
      ('${learner.appId}','${course}','${published}'),
      ('${other.appId}','${course}','${retained}');
    commit;`);
});
afterAll(async () => {
  if (ownerAssigned)
    await sql(
      `delete from private.platform_owner where user_id='${owner.appId}';`,
    );
  // Delete application accounts first so enrollment cascade runs with its real triggers.
  for (const fixture of users) {
    const result = await admin.auth.admin.deleteUser(fixture.subject);
    if (result.error && result.error.status !== 404) throw result.error;
    await sql(`delete from private.app_users where id='${fixture.appId}';`);
  }
  // Only trusted local fixture cleanup bypasses frozen-content triggers.
  await sql(`begin; set local session_replication_role=replica;
    ${["milestone_versions", "lesson_versions", "item_versions", "reference_versions", "asset_versions", "search_documents", "lesson_routes", "item_identities", "lesson_identities", "course_routes", "course_versions"].map((table) => `delete from public.${table} where course_id in ('${course}','${withdrawn}');`).join("\n")}
    delete from public.courses where id in ('${course}','${withdrawn}');
    commit;`);
});

async function read(client: SupabaseClient, courseId = course) {
  const result = await client.rpc("read_workspace", {
    target_course_id: courseId,
  });
  expect(result.error).toBeNull();
  return WorkspaceDescriptorSchema.parse(result.data);
}
it("denies anonymous reads and rejects caller-selected identity", async () => {
  expect(
    (await guest.rpc("read_workspace", { target_course_id: course })).error
      ?.code,
  ).toBe("42501");
  expect(
    (
      await learner.client.rpc("read_workspace", {
        target_course_id: course,
        user_id: other.appId,
      })
    ).error,
  ).not.toBeNull();
});
it("returns virtual defaults without creating learner state", async () => {
  const before = (await owner.client.rpc("account_context")).data;
  expect(await read(owner.client)).toEqual({
    courseId: course,
    versionId: published,
    workspaceEpoch: "0",
    workspaceRevision: "0",
    navigationRevision: "0",
    lastLessonId: null,
    lastSectionId: null,
    expandedMilestoneIds: [],
    lastActivityAt: null,
  });
  expect((await owner.client.rpc("account_context")).data).toEqual(before);
  expect(
    await sql(
      `select count(*) from public.enrollments where user_id='${owner.appId}'; select count(*) from private.mutation_receipts where user_id='${owner.appId}';`,
    ),
  ).toBe("0\n0");
});
it("reads only the caller's pin and preserves bigint precision", async () => {
  await sql(`update public.enrollments set workspace_epoch=9007199254740993, workspace_revision=9223372036854775807, navigation_revision=9007199254740994,
    last_lesson_id='ec000000-0000-4000-8000-000000000001', last_section_id='ac000000-0000-4000-8000-000000000001',
    expanded_milestone_ids=array['fc000000-0000-4000-8000-000000000001']::uuid[], last_activity_at='2026-01-01T12:34:56.123Z'
    where user_id='${learner.appId}' and course_id='${course}';`);
  expect(await read(learner.client)).toMatchObject({
    versionId: published,
    workspaceEpoch: "9007199254740993",
    workspaceRevision: "9223372036854775807",
    navigationRevision: "9007199254740994",
    lastLessonId: "ec000000-0000-4000-8000-000000000001",
    lastSectionId: "ac000000-0000-4000-8000-000000000001",
    expandedMilestoneIds: ["fc000000-0000-4000-8000-000000000001"],
    lastActivityAt: "2026-01-01T12:34:56.123000Z",
  });
  expect(await read(other.client)).toMatchObject({
    versionId: retained,
    workspaceEpoch: "0",
    workspaceRevision: "0",
    lastLessonId: null,
  });
});
it("preserves enrolled editions when the active version changes", async () => {
  await sql(
    `update public.courses set active_version_id='${retained}' where id='${course}';`,
  );
  try {
    expect((await read(learner.client)).versionId).toBe(published);
    expect((await read(owner.client)).versionId).toBe(retained);
  } finally {
    await sql(
      `update public.courses set active_version_id='${published}' where id='${course}';`,
    );
  }
});
it("retains own workspace after withdrawal without exposing another learner's workspace or content", async () => {
  await sql(
    `update public.courses set visibility='withdrawn' where id='${course}';`,
  );
  try {
    expect((await read(learner.client)).versionId).toBe(published);
    expect(
      (await owner.client.rpc("read_workspace", { target_course_id: course }))
        .error?.code,
    ).toBe("P0002");
    expect(
      (
        await learner.client
          .from("course_versions")
          .select("id")
          .eq("id", published)
      ).data,
    ).toEqual([]);
  } finally {
    await sql(
      `update public.courses set visibility='listed' where id='${course}';`,
    );
  }
});
it("returns generic not-found for unknown, hidden and null course IDs", async () => {
  for (const id of ["00000000-0000-4000-8000-000000000099", withdrawn, null]) {
    const result = await owner.client.rpc("read_workspace", {
      target_course_id: id,
    });
    expect(result.error).toMatchObject({ code: "P0002", message: "Not found" });
  }
});
it("fails closed for inactive, incomplete and unlinked accounts", async () => {
  await sql(
    `update public.profiles set account_state='deleting' where user_id='${other.appId}';`,
  );
  try {
    expect(
      (await other.client.rpc("read_workspace", { target_course_id: course }))
        .error?.code,
    ).toBe("42501");
  } finally {
    await sql(
      `update public.profiles set account_state='active' where user_id='${other.appId}';`,
    );
  }
  await sql(`delete from private.user_quotas where user_id='${other.appId}';`);
  expect(
    (await other.client.rpc("read_workspace", { target_course_id: course }))
      .error?.code,
  ).toBe("42501");
  const removed = await admin.auth.admin.deleteUser(other.subject);
  expect(removed.error).toBeNull();
  expect(
    (await other.client.rpc("read_workspace", { target_course_id: course }))
      .error?.code,
  ).toBe("42501");
});
it("marks private RPC responses no-store on success and not-found", async () => {
  const session = await learner.client.auth.getSession();
  for (const id of [course, "00000000-0000-4000-8000-000000000099"]) {
    const response = await fetch(`${url}/rest/v1/rpc/read_workspace`, {
      method: "POST",
      headers: {
        apikey: key!,
        Authorization: `Bearer ${session.data.session!.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ target_course_id: id }),
    });
    expect(response.status).toBe(id === course ? 200 : 404);
    expect(response.headers.get("cache-control")).toContain("no-store");
    await response.json();
  }
});

it("denies an account whose profile is missing", async () => {
  const incomplete = await user();
  await sql(`delete from public.profiles where user_id='${incomplete.appId}';`);
  expect(
    (
      await incomplete.client.rpc("read_workspace", {
        target_course_id: course,
      })
    ).error?.code,
  ).toBe("42501");
});
