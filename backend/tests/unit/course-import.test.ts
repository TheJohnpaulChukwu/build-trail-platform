import { afterEach, expect, it } from "vitest";
import {
  cp,
  mkdtemp,
  readFile,
  mkdir,
  rm,
  writeFile,
  symlink,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { hash, validateCourseDirectory } from "../../src/importing/bundle.js";
const roots: string[] = [];
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "buildtrail-import-"));
  roots.push(root);
  await cp("backend/tests/fixtures/content/two-lessons", root, {
    recursive: true,
  });
  return root;
}
afterEach(async () => {
  for (const root of roots.splice(0))
    await rm(root, { recursive: true, force: true });
});
it("validates differently sized courses deterministically", async () => {
  for (const name of ["one-lesson", "two-lessons"]) {
    const first = await validateCourseDirectory(
      `backend/tests/fixtures/content/${name}`,
    );
    const second = await validateCourseDirectory(
      `backend/tests/fixtures/content/${name}`,
    );
    expect(first.sourceHash).toBe(second.sourceHash);
    expect(first.lessons).toHaveLength(name === "one-lesson" ? 1 : 2);
    expect(first.lessons[0]?.ast.blocks[0]).toMatchObject({
      type: "heading",
      anchor: "understand",
    });
  }
});
it("rejects missing and undeclared files", async () => {
  const root = await fixture();
  await writeFile(join(root, "unexpected.txt"), "not declared");
  await expect(validateCourseDirectory(root)).rejects.toThrow(/undeclared/i);
  await rm(join(root, "unexpected.txt"));
  await rm(join(root, "lessons/01.md"));
  await expect(validateCourseDirectory(root)).rejects.toThrow(/missing/i);
});
it("rejects symbolic links and changed hashed assets", async () => {
  const root = await fixture();
  await rm(join(root, "starter/README.md"));
  await symlink(join(root, "lessons/01.md"), join(root, "starter/README.md"));
  await expect(validateCourseDirectory(root)).rejects.toThrow(/symbolic/i);
  await rm(join(root, "starter/README.md"));
  await writeFile(join(root, "starter/README.md"), "changed");
  await expect(validateCourseDirectory(root)).rejects.toThrow(/hash/i);
});
it("rejects unsafe markup, destinations, unknown anchors and unmapped content", async () => {
  const root = await fixture();
  for (const body of [
    "<script>alert(1)</script>",
    "[bad](javascript:alert%281%29)",
    "![remote](https://example.com/a.png)",
    "[bad](../../outside.md)",
    "[bad](02.md#unknown)",
    "## Unknown\n\nContent.",
  ]) {
    await writeFile(join(root, "lessons/01.md"), `## Understand\n\n${body}\n`);
    await expect(validateCourseDirectory(root)).rejects.toThrow();
  }
});
it("preserves fenced comments and resolves declared local links", async () => {
  const root = await fixture();
  await writeFile(
    join(root, "lessons/01.md"),
    '## Understand\n\n[Next](02.md#understand)\n\n```python\n# not a heading\nprint("hi")\n```\n',
  );
  const result = await validateCourseDirectory(root);
  expect(result.lessons[0]?.ast.blocks).toContainEqual({
    type: "code",
    language: "python",
    text: '# not a heading\nprint("hi")',
  });
  expect(JSON.stringify(result.lessons[0]?.ast)).toContain("lesson:");
});
it("rejects oversized files and invalid UTF-8", async () => {
  const root = await fixture();
  await writeFile(join(root, "lessons/01.md"), Buffer.alloc(1048577, 65));
  await expect(validateCourseDirectory(root)).rejects.toThrow(/limit/i);
  await writeFile(join(root, "lessons/01.md"), Buffer.from([0xff]));
  await expect(validateCourseDirectory(root)).rejects.toThrow(/UTF-8/i);
});
it("rejects manifest identity/section mismatches", async () => {
  const root = await fixture();
  const manifest = JSON.parse(
    await readFile(join(root, "manifest.json"), "utf8"),
  );
  manifest.lessons[0].sections[0].heading = "Missing heading";
  await writeFile(join(root, "manifest.json"), JSON.stringify(manifest));
  await expect(validateCourseDirectory(root)).rejects.toThrow(/section/i);
});
it("converts supported teaching blocks and reference links without losing text", async () => {
  const root = await fixture();
  await writeFile(
    join(root, "lessons/01.md"),
    `## Understand

Plain *emphasis* **strong** and \`inline\` with a hard break.${"  "}
Next line [Setup](../references/setup.md#setup), [download](../starter/README.md) and [docs][docs].

[docs]: https://example.com/docs

> A quotation.

3. Ordered example
4. Second

- [x] A task
- Ordinary item

| Input | Result |
| --- | --- |
| 1 | 2 |

---

~~~
plain code
~~~
`,
  );
  const result = await validateCourseDirectory(root);
  const lesson = result.lessons[0]!;
  expect(lesson.ast.blocks.map((block) => block.type)).toEqual([
    "heading",
    "paragraph",
    "blockquote",
    "list",
    "list",
    "table",
    "thematicBreak",
    "code",
  ]);
  expect(lesson.plainText).toContain("Input Result\n1 2");
  expect(lesson.plainText).toContain("Plain emphasis strong and inline");
  expect(JSON.stringify(lesson.ast)).toContain("reference:");
  expect(JSON.stringify(lesson.ast)).toContain('"checked":true');
  expect(lesson.mapping).toEqual([
    {
      id: "00000000-0000-4000-8000-000000002011",
      anchor: "understand",
      start: 0,
      end: 8,
    },
  ]);
});
it("rejects unsupported Markdown, ambiguous sections and unsafe URL variants", async () => {
  const root = await fixture();
  for (const content of [
    "~~deleted~~",
    "<b>html</b>",
    "# Heading",
    "## Understand\n\nDuplicate",
    "[bad](https://user:pass@example.com)",
    "[bad](//example.com)",
    "[bad](%2fetc/passwd)",
    "[bad](02.md%3fquery)",
    "[bad](02.md#understand#again)",
    "[bad](02.md%zz)",
    "[bad](02.md%00)",
    "[bad](../starter/README.md#no)",
    "[bad](http://example.com)",
    "```python extra\nvalue\n```",
    "```text\n" + "x".repeat(100001) + "\n```",
    "> ## Understand\n> nested",
    "![unlisted](../images/a.png)",
  ]) {
    await writeFile(
      join(root, "lessons/01.md"),
      `## Understand\n\n${content}\n`,
    );
    await expect(validateCourseDirectory(root)).rejects.toThrow();
  }
  await writeFile(join(root, "lessons/01.md"), "## Understand\n");
  await expect(validateCourseDirectory(root)).rejects.toThrow(/empty section/i);
  await writeFile(
    join(root, "lessons/01.md"),
    "Intro\n\n## Understand\n\nBody\n",
  );
  await expect(validateCourseDirectory(root)).rejects.toThrow(/introductory/i);
});
it("rejects text BOMs/NULs, missing manifests and excessive directory entries", async () => {
  const root = await fixture();
  for (const body of ["\ufeff## Understand\n\nText", "## Understand\n\n\0"]) {
    await writeFile(join(root, "lessons/01.md"), body);
    await expect(validateCourseDirectory(root)).rejects.toThrow(/BOM|NUL/);
  }
  await rm(join(root, "manifest.json"));
  await expect(validateCourseDirectory(root)).rejects.toThrow(
    /Missing manifest/,
  );
  for (let index = 0; index < 201; index++)
    await writeFile(join(root, `extra-${index}`), "");
  await expect(validateCourseDirectory(root)).rejects.toThrow(/entry limit/);
});
it("validates and sanitizes declared images and resolves their references", async () => {
  const root = await fixture();
  await mkdir(join(root, "images"));
  const bytes = await sharp({
    create: { width: 2, height: 2, channels: 3, background: "red" },
  })
    .png()
    .withMetadata()
    .toBuffer();
  const path = join(root, "images/example.png");
  await writeFile(path, bytes);
  const manifest = JSON.parse(
    await readFile(join(root, "manifest.json"), "utf8"),
  );
  const asset = {
    id: "00000000-0000-4000-8000-000000002099",
    path: "images/example.png",
    mime: "image/png",
    sha256: hash(bytes),
    purpose: "Example",
    alt: "A red square",
    license: manifest.starter.license,
  };
  manifest.assets.push(asset);
  const save = () =>
    writeFile(join(root, "manifest.json"), JSON.stringify(manifest));
  await save();
  await writeFile(
    join(root, "lessons/01.md"),
    '## Understand\n\n![A red square](../images/example.png "Example")\n\n![Same square][square]\n\n[square]: ../images/example.png\n',
  );
  const bundle = await validateCourseDirectory(root);
  expect(bundle.lessons[0]!.ast.blocks[1]).toEqual({
    type: "image",
    assetId: asset.id,
    alt: "A red square",
    title: "Example",
  });
  expect(
    (await sharp(bundle.assets[0]!.bytes).metadata()).exif,
  ).toBeUndefined();
  asset.alt = "";
  await save();
  await expect(validateCourseDirectory(root)).rejects.toThrow();
  asset.alt = "Square";
  const wrongFormat = await sharp(bytes).jpeg().toBuffer();
  await writeFile(path, wrongFormat);
  asset.sha256 = hash(wrongFormat);
  await save();
  await expect(validateCourseDirectory(root)).rejects.toThrow(/format/);
  await writeFile(path, "not an image");
  asset.sha256 = hash("not an image");
  await save();
  await expect(validateCourseDirectory(root)).rejects.toThrow();
});
it("rejects undeclared empty directories", async () => {
  const root = await fixture();
  await mkdir(join(root, "extra"));
  await expect(validateCourseDirectory(root)).rejects.toThrow(
    /undeclared directory/i,
  );
});
it("rejects an AST too deeply nested for database storage", async () => {
  const root = await fixture();
  await writeFile(
    join(root, "lessons/01.md"),
    `## Understand\n\n${"> ".repeat(20)}Nested\n`,
  );
  await expect(validateCourseDirectory(root)).rejects.toThrow(/AST.*limit/i);
});
