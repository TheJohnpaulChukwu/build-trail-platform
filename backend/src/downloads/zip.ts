import { crc32 } from "node:zlib";
import { DownloadPathSchema } from "../../../shared/contracts/content/downloads.js";
/** Deterministic STORE-only ZIP: bounded inert files, UTF-8 paths and no extraction step. */
export function createStarterZip(
  files: readonly { path: string; bytes: Buffer }[],
): Buffer {
  if (
    files.length > 150 ||
    files.reduce((sum, f) => sum + f.bytes.length, 0) > 25 * 1024 * 1024
  )
    throw new Error("Archive exceeds limits");
  const names = new Set<string>();
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const path = DownloadPathSchema.parse(file.path);
    if (names.has(path)) throw new Error("Duplicate archive path");
    names.add(path);
    const name = Buffer.from(path);
    const checksum = crc32(file.bytes);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x800, 6);
    header.writeUInt16LE(33, 12);
    header.writeUInt32LE(checksum, 14);
    header.writeUInt32LE(file.bytes.length, 18);
    header.writeUInt32LE(file.bytes.length, 22);
    header.writeUInt16LE(name.length, 26);
    const directory = Buffer.alloc(46);
    directory.writeUInt32LE(0x02014b50);
    directory.writeUInt16LE(20, 4);
    directory.writeUInt16LE(20, 6);
    directory.writeUInt16LE(0x800, 8);
    directory.writeUInt16LE(33, 14);
    directory.writeUInt32LE(checksum, 16);
    directory.writeUInt32LE(file.bytes.length, 20);
    directory.writeUInt32LE(file.bytes.length, 24);
    directory.writeUInt16LE(name.length, 28);
    directory.writeUInt32LE(offset, 42);
    local.push(header, name, file.bytes);
    central.push(directory, name);
    offset += header.length + name.length + file.bytes.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}
