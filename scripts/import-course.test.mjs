import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  importArguments,
  importStorageConfiguration,
} from "./import-course.mjs";
test("course import defaults to validation and requires explicit publication state", () => {
  assert.equal(importArguments(["course"]).publish, false);
  assert.equal(
    importArguments([
      "course",
      "--publish",
      "--expected-active",
      "none",
      "--local",
    ]).expectedActive,
    null,
  );
  for (const args of [
    [],
    ["--publish"],
    ["course", "--publish"],
    ["course", "--expected-active", "none"],
    ["course", "--wat"],
    ["course", "--publish", "--publish"],
    ["course", "--assets-dir"],
    ["course", "--expected-active", "bad"],
  ])
    assert.throws(() => importArguments(args));
});
test("course command validates a real directory without a database", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "scripts/import-course.mjs",
      "backend/tests/fixtures/content/two-lessons",
    ],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).lessons, 2);
  const failed = spawnSync(
    process.execPath,
    ["--import", "tsx", "scripts/import-course.mjs", "--publish"],
    { encoding: "utf8" },
  );
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /Usage/);
});

test("remote imports require an explicit complete trusted configuration and cannot combine with --local", () => {
  assert.equal(importStorageConfiguration({}, false), undefined);
  const env = {
    BUILDTRAIL_ASSETS_BUCKET: "course-assets",
    BUILDTRAIL_IMPORT_STORAGE_URL: "https://example.supabase.co",
    BUILDTRAIL_IMPORT_STORAGE_SECRET: "operator-secret",
  };
  assert.deepEqual(importStorageConfiguration(env, false), {
    bucket: "course-assets",
    url: env.BUILDTRAIL_IMPORT_STORAGE_URL,
    secret: env.BUILDTRAIL_IMPORT_STORAGE_SECRET,
  });
  for (const changes of [
    { BUILDTRAIL_ASSETS_BUCKET: "other" },
    { BUILDTRAIL_IMPORT_STORAGE_SECRET: "" },
    { BUILDTRAIL_IMPORT_STORAGE_URL: "http://remote.example" },
    { BUILDTRAIL_IMPORT_STORAGE_URL: "https://user:password@example.com" },
  ])
    assert.throws(
      () => importStorageConfiguration({ ...env, ...changes }, false),
      /^Error: Invalid import storage configuration$/,
    );
  assert.throws(() => importStorageConfiguration(env, true), /cannot combine/);
});
