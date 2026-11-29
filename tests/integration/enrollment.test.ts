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
const course = "c3000000-0000-4000-8000-000000000001";
const withdrawn = "c3000000-0000-4000-8000-000000000002";
const published = "d3000000-0000-4000-8000-000000000001";
const retained = "d3000000-0000-4000-8000-000000000004";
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
    "supabase/tests/database/fixtures/content.inc",
    "utf8",
  )
    .replaceAll("1000000-", "3000000-")
    .replaceAll("fixture-course", "enrollment-fixture-course")
    .replaceAll("withdrawn-fixture", "enrollment-withdrawn-fixture")
    .replaceAll("former-fixture", "enrollment-former-fixture");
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

async function rows(client: SupabaseClient) {
  return client
    .from("enrollments")
    .select("user_id,course_id,pinned_version_id")
    .eq("course_id", course);
}

describe("enrollment reads through real Supabase Data API", () => {
  it("uses application identity and isolates learners and the platform owner", async () => {
    expect(learner.appId).not.toBe(learner.subject);
    for (const [fixture, version] of [
      [learner, published],
      [other, retained],
    ] as const) {
      const result = await rows(fixture.client);
      expect(result.error).toBeNull();
      expect(result.data).toEqual([
        {
          user_id: fixture.appId,
          course_id: course,
          pinned_version_id: version,
        },
      ]);
    }
    const result = await rows(owner.client);
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
    expect((await rows(guest)).error?.code).toBe("42501");
  });
  it("denies browser enrollment writes for guests, learners and owner", async () => {
    for (const client of [guest, learner.client, owner.client]) {
      expect(
        (
          await client.from("enrollments").insert({
            user_id: learner.appId,
            course_id: course,
            pinned_version_id: published,
          })
        ).error?.code,
      ).toBe("42501");
      expect(
        (
          await client
            .from("enrollments")
            .update({ navigation_revision: 1 })
            .eq("course_id", course)
        ).error?.code,
      ).toBe("42501");
      expect(
        (await client.from("enrollments").delete().eq("course_id", course))
          .error?.code,
      ).toBe("42501");
    }
  });
  it("retains the pinned edition when the active publication changes", async () => {
    await sql(
      `update public.courses set active_version_id='${retained}' where id='${course}';`,
    );
    const result = await rows(learner.client);
    expect(result.error).toBeNull();
    expect(result.data).toEqual([
      {
        user_id: learner.appId,
        course_id: course,
        pinned_version_id: published,
      },
    ]);
  });
  it("retains workspace reads after withdrawal without granting content access", async () => {
    const before = await learner.client
      .from("lesson_versions")
      .select("version_id")
      .eq("version_id", published);
    expect(before.error).toBeNull();
    expect(before.data).toEqual([{ version_id: published }]);
    await sql(
      `update public.courses set visibility='withdrawn' where id='${course}';`,
    );
    const result = await rows(learner.client);
    expect(result.error).toBeNull();
    expect(result.data).toEqual([
      {
        user_id: learner.appId,
        course_id: course,
        pinned_version_id: published,
      },
    ]);
    const content = await learner.client
      .from("lesson_versions")
      .select("version_id")
      .eq("version_id", published);
    expect(content.error).toBeNull();
    expect(content.data).toEqual([]);
  });
  it("denies deleting accounts and unlinked identities while retaining their workspace", async () => {
    await sql(
      `update public.profiles set account_state='deleting' where user_id='${learner.appId}';`,
    );
    try {
      const result = await rows(learner.client);
      expect(result.error).toBeNull();
      expect(result.data).toEqual([]);
    } finally {
      await sql(
        `update public.profiles set account_state='active' where user_id='${learner.appId}';`,
      );
    }
    // Keep the signed bearer to exercise a valid but no longer mapped identity.
    await sql(
      `delete from private.auth_identities where user_id='${learner.appId}';`,
    );
    const result = await rows(learner.client);
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
    expect(
      await sql(
        `select count(*) from public.enrollments where user_id='${learner.appId}';`,
      ),
    ).toBe("1");
    await sql(`delete from private.app_users where id='${learner.appId}';`);
    expect(
      await sql(
        `select count(*) from public.enrollments where user_id='${learner.appId}';`,
      ),
    ).toBe("0");
  });
});
