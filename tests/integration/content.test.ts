import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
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
const exec = promisify(execFile);
async function sql(input: string): Promise<string> {
  const process = exec("node", ["scripts/local-db.mjs"], { encoding: "utf8" });
  process.child.stdin?.end(input);
  return (await process).stdout.trim();
}
const course = "c2000000-0000-4000-8000-000000000001";
const withdrawn = "c2000000-0000-4000-8000-000000000002";
const published = "d2000000-0000-4000-8000-000000000001";
const draft = "d2000000-0000-4000-8000-000000000002";
const withdrawnVersion = "d2000000-0000-4000-8000-000000000003";
const retained = "d2000000-0000-4000-8000-000000000004";
const contentTables = [
  "courses",
  "course_routes",
  "course_versions",
  "lesson_identities",
  "item_identities",
  "milestone_versions",
  "lesson_versions",
  "item_versions",
  "lesson_routes",
  "reference_versions",
  "asset_versions",
  "search_documents",
];
const snapshotTables = [
  "milestone_versions",
  "lesson_versions",
  "item_versions",
  "reference_versions",
  "asset_versions",
  "search_documents",
];
let member: SupabaseClient;
let owner: SupabaseClient;
const subjects: string[] = [];
const appIds: string[] = [];
let ownerId: string | undefined;
async function user(): Promise<{ client: SupabaseClient; appId: string }> {
  const email = `content-${randomUUID()}@example.test`;
  const password = randomUUID();
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { role: "owner" },
  });
  if (created.error) throw created.error;
  subjects.push(created.data.user.id);
  const client = createClient(url!, key!, options);
  const signed = await client.auth.signInWithPassword({ email, password });
  if (signed.error) throw signed.error;
  const account = await client.rpc("account_context");
  if (account.error) throw account.error;
  const appId: unknown = account.data.account.userId;
  if (typeof appId !== "string" || !/^[0-9a-f-]{36}$/.test(appId))
    throw new Error("Invalid fixture application identity");
  appIds.push(appId);
  return { client, appId };
}
beforeAll(async () => {
  const learner = await user();
  member = learner.client;
  const administrator = await user();
  owner = administrator.client;
  ownerId = administrator.appId;
  // Refuse to overwrite an existing local operator's owner assignment.
  await sql(
    `insert into private.platform_owner(id,user_id) values (1,'${ownerId}');`,
  );
  const seed = readFileSync(
    "supabase/tests/database/fixtures/content.inc",
    "utf8",
  )
    .replaceAll("1000000-", "2000000-")
    .replaceAll("fixture-course", "api-fixture-course")
    .replaceAll("withdrawn-fixture", "api-withdrawn-fixture")
    .replaceAll("former-fixture", "api-former-fixture");
  await sql(`begin; ${seed}
    insert into public.lesson_routes(course_id,slug,lesson_id)
    values ('${course}','draft-renamed','e2000000-0000-4000-8000-000000000001');
    commit;`);
});
afterAll(async () => {
  // Only trusted LOCAL test cleanup bypasses immutability triggers, for the reserved fixture namespace.
  // Production code cannot use this helper or an administrative credential.
  if ((await sql("select to_regclass('public.courses') is not null;")) === "t")
    await sql(`begin; set local session_replication_role=replica;
    ${[...snapshotTables, "lesson_routes", "item_identities", "lesson_identities", "course_routes", "course_versions"].map((table) => `delete from public.${table} where course_id in ('${course}','${withdrawn}');`).join("\n")}
    delete from public.courses where id in ('${course}','${withdrawn}');
    commit;`);
  if (ownerId)
    await sql(`delete from private.platform_owner where user_id='${ownerId}';`);
  for (const id of subjects) {
    const result = await admin.auth.admin.deleteUser(id);
    if (result.error && result.error.status !== 404) throw result.error;
  }
  if (appIds.length)
    await sql(
      `delete from private.app_users where id in (${appIds.map((id) => `'${id}'`).join(",")});`,
    );
});

describe("course reads through real Supabase Data API", () => {
  it("exposes active and retained published versions to guests and learners", async () => {
    for (const client of [guest, member]) {
      const courses = await client
        .from("courses")
        .select("id")
        .in("id", [course, withdrawn]);
      expect(courses.error).toBeNull();
      expect(courses.data).toEqual([{ id: course }]);
      const versions = await client
        .from("course_versions")
        .select("id")
        .eq("course_id", course)
        .order("id");
      expect(versions.error).toBeNull();
      expect(versions.data).toEqual([{ id: published }, { id: retained }]);
    }
  });
  it("filters every snapshot table and draft-only identities for guests", async () => {
    for (const table of snapshotTables) {
      const result = await guest
        .from(table)
        .select("version_id")
        .in("version_id", [published, draft, withdrawnVersion, retained])
        .order("version_id");
      expect(result.error, table).toBeNull();
      expect(result.data, table).toEqual([
        { version_id: published },
        { version_id: retained },
      ]);
    }
    const routes = await guest
      .from("lesson_routes")
      .select("slug")
      .eq("course_id", course)
      .order("slug");
    expect(routes.error).toBeNull();
    expect(routes.data).toEqual([
      { slug: "first-lesson" },
      { slug: "old-lesson-name" },
    ]);
  });
  it("allows the mapped active owner to read draft and withdrawn snapshots", async () => {
    for (const table of snapshotTables) {
      const result = await owner
        .from(table)
        .select("version_id")
        .in("version_id", [draft, withdrawnVersion])
        .order("version_id");
      expect(result.error, table).toBeNull();
      expect(result.data, table).toEqual([
        { version_id: draft },
        { version_id: withdrawnVersion },
      ]);
    }
    expect(
      (await member.from("course_versions").select("id").eq("id", draft)).data,
    ).toEqual([]);
    const draftRoute = await owner
      .from("lesson_routes")
      .select("slug")
      .eq("course_id", course)
      .eq("slug", "draft-renamed");
    expect(draftRoute.error).toBeNull();
    expect(draftRoute.data).toEqual([{ slug: "draft-renamed" }]);
  });
  it("denies direct content writes even for the owner", async () => {
    for (const client of [guest, member, owner]) {
      for (const table of contentTables) {
        expect(
          (await client.from(table).insert({})).error?.code,
          `${table} insert`,
        ).toBe("42501");
        const field = table === "courses" ? "id" : "course_id";
        expect(
          (
            await client
              .from(table)
              .update({ [field]: course })
              .eq(field, course)
          ).error?.code,
          `${table} update`,
        ).toBe("42501");
        expect(
          (await client.from(table).delete().eq(field, course)).error?.code,
          `${table} delete`,
        ).toBe("42501");
      }
    }
  });
  it("removes privileged draft visibility while the owner's account is deleting", async () => {
    await sql(
      `update public.profiles set account_state='deleting' where user_id='${ownerId}';`,
    );
    try {
      expect(
        (await owner.from("course_versions").select("id").eq("id", draft)).data,
      ).toEqual([]);
      expect(
        (await owner.from("course_versions").select("id").eq("id", published))
          .data,
      ).toEqual([{ id: published }]);
    } finally {
      await sql(
        `update public.profiles set account_state='active' where user_id='${ownerId}';`,
      );
    }
  });
  it("withdraws public access without deleting retained snapshots", async () => {
    await sql(
      `update public.courses set visibility='withdrawn' where id='${course}';`,
    );
    try {
      expect(
        (
          await guest
            .from("lesson_versions")
            .select("version_id")
            .eq("course_id", course)
        ).data,
      ).toEqual([]);
      const owned = await owner
        .from("lesson_versions")
        .select("version_id")
        .eq("course_id", course);
      expect(owned.error).toBeNull();
      expect(owned.data).toHaveLength(3);
    } finally {
      await sql(
        `update public.courses set visibility='listed' where id='${course}';`,
      );
    }
  });
});
