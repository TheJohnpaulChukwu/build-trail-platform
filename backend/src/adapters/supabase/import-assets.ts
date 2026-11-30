import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import type { ImportAssetStore } from "../../importing/import-course.js";

/** Trusted operator adapter only. Never compose this with application requests.
 * Objects are create-only, verified before publication, and never deleted on failure. */
export function createImportAssetStore(
  config: { url: string; secret: string; bucket: "course-assets" },
  fetcher: typeof fetch = fetch,
): ImportAssetStore {
  const client = createClient(config.url, config.secret, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (input, init) =>
        fetcher(input, { ...init, signal: AbortSignal.timeout(30_000) }),
    },
  });
  const bucket = client.storage.from(config.bucket);
  async function verify(path: string, length: number, sha256: string) {
    try {
      const result = await bucket.download(path);
      if (result.error || !result.data || result.data.size !== length)
        throw Error("Missing or truncated asset");
      const bytes = Buffer.from(await result.data.arrayBuffer());
      if (createHash("sha256").update(bytes).digest("hex") !== sha256)
        throw Error("Asset checksum mismatch");
    } catch {
      throw Error("Course asset storage failed");
    }
  }
  return {
    verify,
    async write(path, bytes, mediaType) {
      try {
        const result = await bucket.upload(path, bytes, {
          upsert: false,
          contentType: mediaType,
          cacheControl: "0",
        });
        if (result.error) throw Error("Upload failed");
        await verify(
          path,
          bytes.length,
          createHash("sha256").update(bytes).digest("hex"),
        );
      } catch {
        throw Error("Course asset storage failed");
      }
    },
  };
}
