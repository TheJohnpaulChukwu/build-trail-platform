import test from "node:test";
import assert from "node:assert/strict";
import { rewriteLink } from "./docs-content.mjs";
test("selected docs become site routes and retain anchors", () => {
  assert.equal(
    rewriteLink(
      "../decisions/0018-public-reading-apis.md#contracts",
      "docs/verification/example.md",
    ),
    "/docs/reading-api#contracts",
  );
});
test("other repository files link to GitHub, external URLs remain intact", () => {
  assert.equal(
    rewriteLink("https://example.com", "README.md"),
    "https://example.com",
  );
  assert.equal(rewriteLink("#setup", "README.md"), "#setup");
  assert.match(
    rewriteLink("package.json", "README.md"),
    /github.com.*\/package.json$/,
  );
});
test("broken and escaping local links fail the build", () => {
  assert.throws(() => rewriteLink("missing-file.md", "README.md"), /Missing/);
  assert.throws(() => rewriteLink("../../outside.md", "README.md"), /outside/);
});
