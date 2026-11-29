import { expect, it } from "vitest";
import { sql } from "../helpers/local-database.js";

it("preserves scalar and multiline SQL output", async () => {
  expect(await sql("select 1; select 'two';")).toBe("1\ntwo");
});
it("uses a fresh database session for each call", async () => {
  const first = await sql("select pg_backend_pid();");
  const second = await sql("select pg_backend_pid();");
  expect(second).not.toBe(first);
  await sql(
    "create temporary table fixture_isolation(value int); set role authenticated;",
  );
  expect(
    await sql(
      "select current_user; select to_regclass('fixture_isolation') is null;",
    ),
  ).toBe("postgres\nt");
});
it("rolls back unfinished transactions when the fixture call closes", async () => {
  await sql("begin; create table public.uncommitted_fixture_probe(value int);");
  expect(
    await sql(
      "select to_regclass('public.uncommitted_fixture_probe') is null;",
    ),
  ).toBe("t");
});
it("fails SQL errors and remains usable afterward", async () => {
  await expect(sql("select 1/0;")).rejects.toThrow();
  expect(await sql("select 2;")).toBe("2");
});
it("keeps simultaneous calls on independent sessions", async () => {
  const results = await Promise.all([
    sql("select pg_backend_pid();"),
    sql("select pg_backend_pid();"),
  ]);
  expect(new Set(results).size).toBe(2);
});
it("refuses nonlocal targets and unsupported container execution", async () => {
  const previous = { ...process.env };
  try {
    process.env.TEST_SUPABASE_URL = "https://example.com";
    await expect(sql("select 1;")).rejects.toThrow("local");
    process.env.TEST_SUPABASE_URL = previous.TEST_SUPABASE_URL;
    process.env.TEST_DATABASE_ENGINE = "unexpected";
    await expect(sql("select 1;")).rejects.toThrow("engine");
    process.env.TEST_DATABASE_ENGINE = "podman";
    process.env.CONTAINER_HOST = "ssh://example.com";
    await expect(sql("select 1;")).rejects.toThrow("local");
  } finally {
    for (const key of [
      "TEST_SUPABASE_URL",
      "TEST_DATABASE_ENGINE",
      "CONTAINER_HOST",
    ]) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});
