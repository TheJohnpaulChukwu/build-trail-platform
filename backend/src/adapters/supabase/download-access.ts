import type { DownloadAccess } from "../../download-access.js";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { realpath, open } from "node:fs/promises";
import { resolve, sep, basename } from "node:path";
import { constants } from "node:fs";
import { createHash } from "node:crypto";
import { UuidSchema } from "../../../../shared/contracts/common.js";
import { StarterInventorySchema } from "../../../../shared/contracts/content/downloads.js";
import type { ServerConfig } from "../../config.js";
import { createStarterZip } from "../../downloads/zip.js";
const rowsSchema = z.strictObject({
  courseId: UuidSchema,
  versionId: UuidSchema,
  version: z.string(),
  assets: z
    .array(
      z.strictObject({
        assetId: UuidSchema,
        storagePath: z.string().max(512),
        bytes: z.number().int().min(0).max(26214400),
        sha256: z.string().regex(/^[a-f0-9]{64}$/),
        purpose: z.enum(["image", "starter", "starter_archive"]),
        mediaType: z.string(),
      }),
    )
    .max(300),
});
/** Public metadata authorizes every request before reading immutable local or private bucket bytes. */
export function createDownloadAccess(
  config: Pick<
    ServerConfig,
    | "supabaseUrl"
    | "supabasePublishableKey"
    | "assetsDirectory"
    | "assetsBucket"
  >,
  fetcher: typeof fetch = fetch,
): DownloadAccess {
  return {
    async read(kind, pin, signal) {
      try {
        signal.throwIfAborted();
        const client = createClient(
          config.supabaseUrl,
          config.supabasePublishableKey,
          {
            auth: {
              persistSession: false,
              autoRefreshToken: false,
              detectSessionInUrl: false,
            },
            global: {
              fetch: (input, init) => fetcher(input, { ...init, signal }),
            },
          },
        );
        const response = await client
          .from("course_versions")
          .select(
            "courseId:course_id,versionId:id,version:version_label,assets:asset_versions(assetId:asset_id,storagePath:storage_path,bytes,sha256,purpose,mediaType:media_type)",
          )
          .eq("course_id", pin.courseId)
          .eq("id", pin.versionId)
          .eq("state", "published")
          .maybeSingle();
        if (response.error) return { kind: "unavailable" };
        if (!response.data) return { kind: "not-found" };
        const row = rowsSchema.parse(response.data);
        if (row.courseId !== pin.courseId || row.versionId !== pin.versionId)
          throw Error("Mismatched edition");
        const prefix = `${pin.courseId}/${pin.versionId}/starter/`;
        const files = row.assets
          .filter((a) => a.purpose === "starter")
          .map((a) => {
            if (
              !a.storagePath.startsWith(prefix) ||
              a.mediaType !== "text/plain"
            )
              throw Error("Invalid starter metadata");
            return {
              assetId: a.assetId,
              path: a.storagePath.slice(prefix.length),
              bytes: a.bytes,
              sha256: a.sha256,
            };
          });
        const inventory = StarterInventorySchema.parse({
          courseId: pin.courseId,
          versionId: pin.versionId,
          version: row.version,
          files,
        });
        inventory.files.sort((a, b) => a.path.localeCompare(b.path));
        if (
          new Set(files.map((f) => f.path)).size !== files.length ||
          new Set(files.map((f) => f.assetId)).size !== files.length ||
          files.reduce((sum, f) => sum + f.bytes, 0) > 25 * 1024 * 1024
        )
          throw Error("Invalid inventory");
        if (kind === "starter") return { kind: "inventory", data: inventory };
        const selected =
          kind === "file"
            ? inventory.files.filter((f) => f.assetId === pin.assetId)
            : inventory.files;
        if (!selected.length) return { kind: "not-found" };
        if (!config.assetsDirectory && !config.assetsBucket)
          return { kind: "unavailable" };
        const root = config.assetsDirectory
          ? await realpath(resolve(config.assetsDirectory))
          : undefined;
        const loaded: { path: string; bytes: Buffer }[] = [];
        for (const file of selected) {
          signal.throwIfAborted();
          if (config.assetsBucket) {
            const result = await client.storage
              .from(config.assetsBucket)
              .download(prefix + file.path);
            if (result.error || !result.data || result.data.size !== file.bytes)
              throw Error("Asset size mismatch or unavailable");
            const bytes = Buffer.from(await result.data.arrayBuffer());
            if (
              createHash("sha256").update(bytes).digest("hex") !== file.sha256
            )
              throw Error("Asset checksum mismatch");
            loaded.push({ path: file.path, bytes });
            continue;
          }
          if (!root) throw Error("Missing storage");
          const path = await realpath(resolve(root, prefix + file.path));
          if (!path.startsWith(root + sep))
            throw Error("Asset escapes storage");
          const handle = await open(
            path,
            constants.O_RDONLY | constants.O_NOFOLLOW,
          );
          try {
            const stat = await handle.stat();
            if (!stat.isFile() || stat.size !== file.bytes)
              throw Error("Asset size mismatch");
            const bytes = Buffer.alloc(file.bytes);
            let read = 0;
            while (read < bytes.length) {
              signal.throwIfAborted();
              const chunk = await handle.read(
                bytes,
                read,
                bytes.length - read,
                read,
              );
              if (!chunk.bytesRead) throw Error("Truncated asset");
              read += chunk.bytesRead;
            }
            if (
              createHash("sha256").update(bytes).digest("hex") !== file.sha256
            )
              throw Error("Asset checksum mismatch");
            loaded.push({ path: file.path, bytes });
          } finally {
            await handle.close();
          }
        }
        signal.throwIfAborted();
        const bytes =
          kind === "file" ? loaded[0]!.bytes : createStarterZip(loaded);
        return {
          kind: "bytes",
          bytes,
          filename:
            kind === "file"
              ? basename(loaded[0]!.path)
              : `starter-${row.version}.zip`,
          mediaType: kind === "file" ? "text/plain" : "application/zip",
          sha256: createHash("sha256").update(bytes).digest("hex"),
        };
      } catch {
        return { kind: "unavailable" };
      }
    },
  };
}
