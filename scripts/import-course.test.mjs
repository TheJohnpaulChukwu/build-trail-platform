import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { importArguments } from "./import-course.mjs";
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
