import { URL } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { staticClient } from "fumadocs-core/search/client/orama-static";

// Exercise the real browser search client against the exported production index.
test("static search finds guide headings, preserves links and handles no results", async () => {
  const index = await readFile(
    new URL("../../dist/docs/client/search.json", import.meta.url),
  );
  const server = createServer((_request, response) => {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(index);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const client = staticClient({
      from: `http://127.0.0.1:${server.address().port}/search.json`,
    });
    const results = await client.search("publication");
    assert.ok(
      results.some((result) => result.url.startsWith("/docs/course-import#")),
    );
    for (const result of results) assert.match(result.url, /^\/docs(?:\/|#|$)/);
    assert.deepEqual(await client.search("zzzznonexistentword987654321"), []);
    const api = await client.search("outline");
    assert.ok(api.some((result) => result.url.startsWith("/docs/reading-api")));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
