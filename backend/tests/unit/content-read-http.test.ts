import { afterEach, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { createHandler } from "../../src/handler.js";
import type { ContentAccess } from "../../src/content-access.js";
const servers: Server[] = [];
afterEach(async () => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
async function start(content?: ContentAccess) {
  const server = createServer(
    createHandler(
      { release: "test", requestTimeoutMs: 20 },
      {
        read: async () => {
          throw new Error("Public reads must not access account");
        },
      },
      () => {},
      undefined,
      content,
    ),
  );
  servers.push(server);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("No listener");
  return `http://127.0.0.1:${addr.port}/api/v1/content`;
}
it("returns bounded errors without provider details and requires GET", async () => {
  for (const kind of ["not-found", "unavailable"] as const) {
    const url = await start({ read: async () => ({ kind }) });
    const response = await fetch(`${url}/courses`);
    expect(response.status).toBe(kind === "not-found" ? 404 : 503);
    expect(response.headers.get("cache-control")).toBe("no-store");
  }
  const url = await start();
  expect((await fetch(`${url}/courses`)).status).toBe(503);
  expect((await fetch(`${url}/courses?limit=${"a".repeat(2100)}`)).status).toBe(
    400,
  );
  const method = await fetch(`${url}/courses`, { method: "POST" });
  expect(method.status).toBe(405);
  expect(method.headers.get("allow")).toBe("GET");
});
it("serves public reads even without a login and passes one deadline", async () => {
  const url = await start({
    read: async (query, signal) => {
      expect(query).toEqual({ kind: "courses", limit: 20 });
      expect(signal.aborted).toBe(false);
      return { kind: "success", data: { courses: [], nextCursor: null } };
    },
  });
  const response = await fetch(`${url}/courses`);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ courses: [], nextCursor: null });
});
