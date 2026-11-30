import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { localDatabaseContainer } from "./supabase.mjs";

test("local SQL targets the selected workdir project, never a hardcoded shared container", () => {
  const root = mkdtempSync(join(tmpdir(), "buildtrail-target-"));
  try {
    mkdirSync(join(root, "supabase"));
    writeFileSync(
      join(root, "supabase/config.jsonc"),
      '{"project_id":"release-isolated",}',
    );
    assert.equal(localDatabaseContainer(root), "supabase_db_release-isolated");
    writeFileSync(
      join(root, "supabase/config.jsonc"),
      '{"project_id":"../bad",}',
    );
    assert.throws(() => localDatabaseContainer(root));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
