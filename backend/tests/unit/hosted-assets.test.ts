import { expect, it } from "vitest";
import { createHash } from "node:crypto";
import { loadServerConfig } from "../../src/config.js";
import { createDownloadAccess } from "../../src/adapters/supabase/download-access.js";
const env = {
  APP_ENV: "test",
  APP_ORIGIN: "http://127.0.0.1:5173",
  SUPABASE_URL: "http://127.0.0.1:54321",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  RELEASE: "test",
  REQUEST_TIMEOUT_MS: "5000",
};
const courseId = "00000000-0000-4000-8000-000000000001";
const versionId = "00000000-0000-4000-8000-000000000002";
const assetId = "00000000-0000-4000-8000-000000000003";
const bytes = Buffer.from("starter\n");
it("selects persistent storage without a local fallback and rejects ambiguous configuration", () => {
  expect(
    loadServerConfig({ ...env, BUILDTRAIL_ASSETS_BUCKET: "course-assets" }),
  ).toMatchObject({ assetsBucket: "course-assets" });
  expect(
    loadServerConfig({ ...env, BUILDTRAIL_ASSETS_BUCKET: "course-assets" })
      .assetsDirectory,
  ).toBeUndefined();
  expect(() =>
    loadServerConfig({
      ...env,
      BUILDTRAIL_ASSETS_BUCKET: "course-assets",
      BUILDTRAIL_ASSETS_DIRECTORY: "/tmp/assets",
    }),
  ).toThrow();
  expect(() =>
    loadServerConfig({ ...env, BUILDTRAIL_ASSETS_BUCKET: "other" }),
  ).toThrow();
});
it("serves verified remote bytes with the public key and denies corrupt/missing/unpublished assets", async () => {
  for (const scenario of [
    "ok",
    "corrupt",
    "missing",
    "unpublished",
    "traversal",
  ]) {
    let storageReads = 0;
    const fetcher: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes("/rest/v1/"))
        return new Response(
          JSON.stringify(
            scenario === "unpublished"
              ? null
              : {
                  courseId,
                  versionId,
                  version: "1.0.0",
                  assets: [
                    {
                      assetId,
                      storagePath: `${courseId}/${versionId}/starter/${scenario === "traversal" ? "../bad" : "README.md"}`,
                      bytes: bytes.length,
                      sha256: createHash("sha256").update(bytes).digest("hex"),
                      purpose: "starter",
                      mediaType: "text/plain",
                    },
                  ],
                },
          ),
          { headers: { "Content-Type": "application/json" } },
        );
      storageReads++;
      expect(new Headers(init?.headers).get("apikey")).toBe(
        env.SUPABASE_PUBLISHABLE_KEY,
      );
      expect(url).toContain(
        `/storage/v1/object/course-assets/${courseId}/${versionId}/starter/README.md`,
      );
      return scenario === "missing"
        ? new Response('{"message":"not found"}', { status: 404 })
        : new Response(
            scenario === "corrupt" ? Buffer.from("changed\n") : bytes,
          );
    };
    const access = createDownloadAccess(
      loadServerConfig({ ...env, BUILDTRAIL_ASSETS_BUCKET: "course-assets" }),
      fetcher,
    );
    const result = await access.read(
      "file",
      { courseId, versionId, assetId },
      new AbortController().signal,
    );
    expect(result.kind).toBe(
      scenario === "ok"
        ? "bytes"
        : scenario === "unpublished"
          ? "not-found"
          : "unavailable",
    );
    expect(storageReads).toBe(
      ["unpublished", "traversal"].includes(scenario) ? 0 : 1,
    );
    if (result.kind === "bytes") expect(result.bytes).toEqual(bytes);
  }
});
