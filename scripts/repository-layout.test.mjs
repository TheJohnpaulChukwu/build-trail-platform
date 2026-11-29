import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

test("application entry points live in their owning modules", () => {
  for (const path of [
    "frontend/index.html",
    "frontend/src/app/main.tsx",
    "backend/src/local.ts",
    "backend/api/v1/health.ts",
    "shared/contracts/identity.ts",
    "database/supabase/config.jsonc",
  ]) {
    assert.ok(existsSync(path), `Missing module entry: ${path}`);
  }
  for (const path of [
    "src",
    "server",
    "api",
    "supabase",
    "tests",
    "index.html",
  ]) {
    assert.equal(existsSync(path), false, `Old root entry remains: ${path}`);
  }
});
test("the existing local database identity remains stable", () => {
  assert.match(
    readFileSync("database/supabase/config.jsonc", "utf8"),
    /"project_id": "build-trail-platform"/,
  );
});
