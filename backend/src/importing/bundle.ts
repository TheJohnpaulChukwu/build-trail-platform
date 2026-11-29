import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, open, readdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { parseManifestJson } from "../../../shared/contracts/content/manifest.js";
import { parseCourseMarkdown } from "./markdown.js";
export const hash = (value: string | Uint8Array): string =>
  createHash("sha256").update(value).digest("hex");
export function utf8(bytes: Uint8Array, path: string): string {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      bytes,
    );
  } catch {
    throw new Error(`${path}: Invalid UTF-8`);
  }
  if (text.startsWith("\ufeff") || text.includes("\0"))
    throw new Error(`${path}: BOM and NUL are not allowed`);
  return text;
}
/** Read a bounded, trusted local directory once; all later writes use these accepted bytes. */
export async function validateCourseDirectory(root: string) {
  const files = new Map<string, Buffer>();
  const directories: string[] = [];
  let entries = 0;
  let total = 0;
  async function walk(relative: string): Promise<void> {
    const path = join(root, relative);
    const stat = await lstat(path);
    if (stat.isSymbolicLink())
      throw new Error(`${relative}: Symbolic links are not allowed`);
    if (relative && ++entries > 200)
      throw new Error("Bundle entry limit exceeded");
    if (stat.isDirectory()) {
      if (relative) directories.push(relative);
      for (const name of (await readdir(path)).sort())
        await walk(relative ? `${relative}/${name}` : name);
      return;
    }
    if (!stat.isFile()) throw new Error(`${relative}: Expected regular file`);
    let limit = 1048576;
    if (relative === "manifest.json") limit = 262144;
    else if (relative.startsWith("images/")) limit = 5242880;
    if (stat.size > limit || total + stat.size > 26214400)
      throw new Error(`${relative}: File or bundle byte limit exceeded`);
    const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const bytes = Buffer.alloc(limit + 1);
      let length = 0;
      while (length <= limit) {
        const read = await handle.read(bytes, length, bytes.length - length);
        if (!read.bytesRead) break;
        length += read.bytesRead;
      }
      total += length;
      if (length > limit || total > 26214400)
        throw new Error(`${relative}: File or bundle byte limit exceeded`);
      files.set(relative, Buffer.from(bytes.subarray(0, length)));
    } finally {
      await handle.close();
    }
  }
  await walk("");
  const manifestBytes = files.get("manifest.json");
  if (!manifestBytes) throw new Error("Missing manifest.json");
  const manifest = parseManifestJson(utf8(manifestBytes, "manifest.json"));
  const declared = new Set([
    "manifest.json",
    ...manifest.lessons.map((item) => item.path),
    ...manifest.references.map((item) => item.path),
    ...manifest.assets.map((item) => item.path),
    ...manifest.starter.files.map((item) => item.path),
  ]);
  for (const directory of directories) {
    if (![...declared].some((path) => path.startsWith(`${directory}/`)))
      throw new Error(`${directory}: Undeclared directory`);
  }
  for (const path of files.keys())
    if (!declared.has(path)) throw new Error(`${path}: Undeclared file`);
  for (const path of declared)
    if (!files.has(path)) throw new Error(`${path}: Missing file`);
  const sourceHash = hash(
    JSON.stringify([...files].map(([path, bytes]) => [path, hash(bytes)])),
  );
  const manifestHash = hash(JSON.stringify(manifest));
  const assets: {
    id: string;
    path: string;
    bytes: Buffer;
    mime: string;
    purpose: "image" | "starter";
  }[] = [];
  for (const item of [...manifest.assets, ...manifest.starter.files]) {
    const bytes = files.get(item.path)!;
    if (hash(bytes) !== item.sha256)
      throw new Error(`${item.path}: SHA-256 hash mismatch`);
    if ("mime" in item) {
      const image = sharp(bytes, {
        limitInputPixels: 20_000_000,
        failOn: "warning",
      });
      const metadata = await image.metadata();
      if (
        `image/${metadata.format}` !== item.mime ||
        !metadata.width ||
        !metadata.height ||
        metadata.width > 10000 ||
        metadata.height > 10000 ||
        (metadata.pages ?? 1) > 1
      )
        throw new Error(`${item.path}: Image format or dimensions rejected`);
      const sanitized = await image.toBuffer();
      if (sanitized.length > 5242880)
        throw new Error(`${item.path}: Sanitized image byte limit exceeded`);
      assets.push({
        id: item.id,
        path: item.path,
        bytes: sanitized,
        mime: item.mime,
        purpose: "image",
      });
    } else {
      utf8(bytes, item.path);
      assets.push({
        id: item.id,
        path: item.path,
        bytes,
        mime: "text/plain",
        purpose: "starter",
      });
    }
  }
  function document(
    item:
      (typeof manifest.lessons)[number] | (typeof manifest.references)[number],
  ) {
    const bytes = files.get(item.path)!;
    const body = utf8(bytes, item.path).replace(/\r\n?/g, "\n");
    const parsed = parseCourseMarkdown(body, item.path, manifest);
    return {
      id: item.id,
      body,
      sourceHash: hash(bytes),
      astHash: hash(JSON.stringify(parsed.ast)),
      ...parsed,
    };
  }
  const lessons = manifest.lessons.map(document);
  const references = manifest.references.map(document);
  if (
    Buffer.byteLength(
      JSON.stringify(
        [...lessons, ...references].map((item) => ({
          id: item.id,
          plainText: item.plainText,
        })),
      ),
    ) > 2097152
  )
    throw new Error("Search index byte limit exceeded");
  return { manifest, sourceHash, manifestHash, lessons, references, assets };
}
