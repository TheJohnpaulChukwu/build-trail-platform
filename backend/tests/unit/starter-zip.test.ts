import { expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { createStarterZip } from "../../src/downloads/zip.js";
it("creates an extractable deterministic ZIP with preserved folders and exact bytes", () => {
  const files = [
    { path: "README.md", bytes: Buffer.from("Start here\n") },
    { path: "course_tests/test_core.py", bytes: Buffer.from("assert True\n") },
  ];
  const archive = createStarterZip(files);
  expect(createStarterZip(files)).toEqual(archive);
  const actual = JSON.parse(
    execFileSync(
      "python3",
      [
        "-c",
        `import sys,zipfile,io,json
z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))
assert z.testzip() is None
print(json.dumps({name:z.read(name).decode() for name in z.namelist()}))`,
      ],
      { input: archive, encoding: "utf8" },
    ),
  );
  expect(actual).toEqual({
    "README.md": "Start here\n",
    "course_tests/test_core.py": "assert True\n",
  });
});
it("rejects unsafe names, duplicate paths and archive size excesses", () => {
  for (const path of ["../secret", "/etc/passwd", "a\\b", "a//b", "a/./b"])
    expect(() =>
      createStarterZip([{ path, bytes: Buffer.alloc(0) }]),
    ).toThrow();
  expect(() =>
    createStarterZip([
      { path: "same", bytes: Buffer.alloc(0) },
      { path: "same", bytes: Buffer.alloc(0) },
    ]),
  ).toThrow();
  expect(() =>
    createStarterZip([{ path: "big", bytes: Buffer.alloc(26 * 1024 * 1024) }]),
  ).toThrow();
});
