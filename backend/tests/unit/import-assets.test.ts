import { expect, it } from "vitest";
import { createHash } from "node:crypto";
import { createImportAssetStore } from "../../src/adapters/supabase/import-assets.js";
const bytes = Buffer.from("starter\n");
const sha256 = createHash("sha256").update(bytes).digest("hex");
const path =
  "00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002/starter/README.md";
it("uploads without overwrite and verifies the persisted bytes before returning", async () => {
  const methods: string[] = [];
  const store = createImportAssetStore(
    {
      url: "https://project.supabase.co",
      secret: "trusted-test-secret",
      bucket: "course-assets",
    },
    async (_input, init) => {
      methods.push(init?.method ?? "GET");
      if (init?.method === "POST") {
        expect(new Headers(init.headers).get("x-upsert")).toBe("false");
        return new Response('{"Key":"asset"}', {
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(bytes);
    },
  );
  await store.write(path, bytes, "text/plain");
  expect(methods).toEqual(["POST", "GET"]);
  await store.verify(path, bytes.length, sha256);
});
it("fails closed on existing objects, corrupt bytes and transport failures without leaking secrets", async () => {
  for (const scenario of ["exists", "corrupt", "truncated", "transport"]) {
    const store = createImportAssetStore(
      {
        url: "https://project.supabase.co",
        secret: "DO_NOT_LOG",
        bucket: "course-assets",
      },
      async (_input, init) => {
        if (scenario === "transport") throw Error("DO_NOT_LOG");
        if (scenario === "exists")
          return new Response('{"message":"DO_NOT_LOG"}', { status: 409 });
        return init?.method === "POST"
          ? new Response("{}")
          : new Response(scenario === "truncated" ? "bad" : "changed\n");
      },
    );
    await expect(store.write(path, bytes, "text/plain")).rejects.toThrow(
      /^Course asset storage failed$/,
    );
  }
});
