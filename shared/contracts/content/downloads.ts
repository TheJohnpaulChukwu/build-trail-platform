import { z } from "zod";
import { UuidSchema } from "../common.js";
export const DownloadPathSchema = z
  .string()
  .min(1)
  .max(240)
  .refine(
    (value) =>
      new TextEncoder().encode(value).length <= 240 &&
      // Control characters cannot occur in portable download paths.
      // eslint-disable-next-line no-control-regex
      !/[\\:%?#\x00-\x1f\x7f]/.test(value) &&
      value
        .split("/")
        .every((part) => part.length > 0 && part !== "." && part !== ".."),
  );
export const StarterFileSchema = z.strictObject({
  assetId: UuidSchema,
  path: DownloadPathSchema,
  bytes: z.number().int().min(0).max(1048576),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
export const StarterInventorySchema = z.strictObject({
  courseId: UuidSchema,
  versionId: UuidSchema,
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  files: z.array(StarterFileSchema).max(150),
});
export type StarterInventory = z.infer<typeof StarterInventorySchema>;
export type DownloadKind = "starter" | "file" | "archive";
export function parseDownloadQuery(
  kind: DownloadKind,
  params: URLSearchParams,
) {
  const values: Record<string, string> = {};
  for (const [key, value] of params) {
    if (Object.hasOwn(values, key)) throw new Error("Duplicate parameter");
    Object.defineProperty(values, key, { value, enumerable: true });
  }
  const pin = {
    courseId: UuidSchema.transform((v) => v.toLowerCase()),
    versionId: UuidSchema.transform((v) => v.toLowerCase()),
  };
  return kind === "file"
    ? z
        .strictObject({
          ...pin,
          assetId: UuidSchema.transform((v) => v.toLowerCase()),
        })
        .parse(values)
    : z.strictObject(pin).parse(values);
}
