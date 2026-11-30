import { expect, it, vi } from "vitest";
import { createDownloadAccess } from "../../src/adapters/supabase/download-access.js";
import { parseDownloadQuery } from "../../../shared/contracts/content/downloads.js";
const courseId = "11111111-1111-4111-8111-111111111111";
const versionId = "22222222-2222-4222-8222-222222222222";
const assetId = "33333333-3333-4333-8333-333333333333";
const pin = { courseId, versionId, assetId };
const asset = {
  assetId,
  storagePath: `${courseId}/${versionId}/starter/a.py`,
  purpose: "starter",
  mediaType: "text/plain",
  bytes: 1,
  sha256: "a".repeat(64),
};
const row = { courseId, versionId, version: "1.0.0", assets: [asset] };
function access(data: unknown, status = 200) {
  return createDownloadAccess(
    { supabaseUrl: "http://localhost:54321", supabasePublishableKey: "public" },
    vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
}
it("rejects provider failures, malformed metadata and edition mismatch", async () => {
  const signal = new AbortController().signal;
  expect(
    await access({ message: "down" }, 503).read("starter", pin, signal),
  ).toEqual({ kind: "unavailable" });
  for (const data of [
    { ...row, courseId: versionId },
    { ...row, assets: [{ ...asset, storagePath: "../secret" }] },
    { ...row, assets: [{ ...asset, mediaType: "text/html" }] },
    { ...row, assets: [asset, asset] },
    { ...row, assets: [{ ...asset, bytes: 1048577 }] },
  ])
    expect(await access(data).read("starter", pin, signal)).toEqual({
      kind: "unavailable",
    });
  expect(await access(row).read("file", pin, signal)).toEqual({
    kind: "unavailable",
  });
  expect(
    await access({ ...row, assets: [] }).read("archive", pin, signal),
  ).toEqual({ kind: "not-found" });
  expect(await access(row).read("starter", pin, AbortSignal.abort())).toEqual({
    kind: "unavailable",
  });
});
it("validates download query identity without accepting path or duplicate parameters", () => {
  const query = new URLSearchParams(pin);
  expect(parseDownloadQuery("file", query)).toEqual(pin);
  for (const value of [
    `${query}&assetId=${assetId}`,
    `${query}&path=secret`,
    `courseId=bad&versionId=${versionId}`,
    `courseId=${courseId}&versionId=${versionId}&__proto__=x`,
  ])
    expect(() =>
      parseDownloadQuery("file", new URLSearchParams(value)),
    ).toThrow();
});
