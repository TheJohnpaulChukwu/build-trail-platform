import { test } from "node:test";
import assert from "node:assert/strict";
import { hostingRoutes } from "./build-hosting.mjs";

test("hosting routes keep every API request ahead of SPA fallback", () => {
  const routes = hostingRoutes("https://example.supabase.co");
  const api = routes.findIndex((route) => route.dest === "/api");
  const spa = routes.findIndex((route) => route.dest === "/index.html");
  assert.ok(api >= 0 && spa > api);
  for (const path of ["/api", "/api/v1/health", "/api/unknown"])
    assert.match(path, new RegExp(routes[api].src));
  assert.doesNotMatch("/apiculture", new RegExp(routes[api].src));
  assert.ok(
    routes[0].headers["Content-Security-Policy"].includes("object-src 'none'"),
  );
  assert.throws(() => hostingRoutes("https://example.com/; unsafe"));
});
