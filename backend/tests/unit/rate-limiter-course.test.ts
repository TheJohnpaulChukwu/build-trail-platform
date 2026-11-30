import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { validateCourseDirectory } from "../../src/importing/bundle.js";

const root = "content/public/rate-limiter-python";
describe("the complete rate limiter study course", () => {
  it("imports all 30 ordered lessons with portable references and learning items", async () => {
    const { manifest } = await validateCourseDirectory(root);
    expect(manifest.lessons).toHaveLength(30);
    expect(manifest.milestones.map((m) => m.lessonIds.length)).toEqual([
      7, 7, 6, 5, 5,
    ]);
    expect(manifest.references.map((r) => r.slug)).toEqual(
      expect.arrayContaining([
        "setup",
        "shared-rules",
        "algorithm-comparison",
        "python-techniques",
        "debugging",
        "optional-legacy",
        "shared-storage-limitations",
        "study-journal",
        "review-rubric",
        "primary-references",
        "overview",
      ]),
    );
    for (const [index, lesson] of manifest.lessons.entries()) {
      expect(lesson.path).toMatch(new RegExp(`/0?${index + 1}-`));
      expect(lesson.checklist).toHaveLength(6);
      expect(lesson.sections.map((s) => s.role)).toEqual(
        expect.arrayContaining([
          "objective",
          "guided-exercise",
          "checklist",
          "reflection",
        ]),
      );
      expect(await readFile(`${root}/${lesson.path}`, "utf8")).not.toMatch(
        /\/home\/|\.\.\/COURSE\.md/,
      );
    }
  });
});

it("keeps the starter unfinished while its supplied transport passes", () => {
  const cwd = `${root}/starter`;
  const run = (directory: string, pattern?: string) =>
    spawnSync(
      "python3",
      [
        "-m",
        "unittest",
        "discover",
        "-s",
        directory,
        ...(pattern ? ["-p", pattern] : []),
        "-v",
      ],
      {
        cwd,
        encoding: "utf8",
        env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
      },
    );
  const core = run("course_tests");
  expect(core.status).toBe(1);
  expect(core.stderr).toContain("Ran 11 tests");
  expect(core.stderr).toContain("FAILED (errors=10)");
  expect(
    core.stderr.match(/NotImplementedError: Implement lessons 4–6 here\./g),
  ).toHaveLength(10);
  const transport = run("integration_tests", "test_transport.py");
  expect(transport.status, transport.stderr).toBe(0);
  expect(transport.stderr).toContain("Ran 7 tests");
  const adapter = run("integration_tests", "test_adapter.py");
  expect(adapter.status).toBe(1);
  expect(adapter.stderr).toContain("FAILED (errors=11)");
  expect(
    adapter.stderr.match(
      /NotImplementedError: Implement the lesson 7 adapter here\./g,
    ),
  ).toHaveLength(11);
  const invalidGroup = spawnSync("sh", ["run_tests.sh", "02"], {
    cwd,
    encoding: "utf8",
  });
  expect(invalidGroup.status).toBe(2);
});

it("accounts for every source block and freezes the reviewed output hashes", async () => {
  const report = JSON.parse(
    await readFile("content/reports/rate-limiter-python.json", "utf8"),
  ) as {
    files: {
      sourcePath: string;
      originalBlockCount?: number;
      sourceHash: string;
      targetHash?: string;
      category?: string;
      blocks?: {
        category: string;
        targetDocument: string | null;
        sourceLines: number[];
      }[];
    }[];
    outputs: { path: string; sha256: string }[];
  };
  expect(
    report.files.filter((f) => f.sourcePath.startsWith("lessons/")),
  ).toHaveLength(30);
  for (const file of report.files) {
    if (file.blocks) {
      expect(file.blocks).toHaveLength(file.originalBlockCount!);
      let previousEnd = 0;
      for (const block of file.blocks) {
        expect(block.sourceLines[0]).toBeGreaterThan(previousEnd);
        previousEnd = block.sourceLines[1]!;
        if (!block.targetDocument)
          expect(["navigation-conversion", "duplicate-exclusion"]).toContain(
            block.category,
          );
      }
    } else {
      expect(file.category).toBe("unchanged");
      expect(file.targetHash).toBe(file.sourceHash);
    }
  }
  for (const output of report.outputs) {
    expect(
      createHash("sha256")
        .update(await readFile(`${root}/${output.path}`))
        .digest("hex"),
      output.path,
    ).toBe(output.sha256);
  }
});
it("provides a section-bound explanatory diagram for every lesson in the new edition", async () => {
  const { manifest } = await validateCourseDirectory(root);
  expect(manifest.version).toBe("1.2.0");
  const types = new Set<string>();
  for (const lesson of manifest.lessons) {
    const diagrams = lesson.visuals.filter(
      (v) => v.rendererId !== "state-ledger",
    );
    expect(diagrams, lesson.title).toHaveLength(1);
    expect(lesson.sections.some((s) => s.id === diagrams[0]!.sectionId)).toBe(
      true,
    );
    types.add(diagrams[0]!.rendererId);
  }
  expect([...types].sort()).toEqual([
    "comparison",
    "process-flow",
    "state-trace",
  ]);
});

it("binds token-bucket teaching presets only to lessons 11 and 12", async () => {
  const { manifest } = await validateCourseDirectory(root);
  expect(
    manifest.lessons.flatMap((l, i) =>
      l.demos.map((d) => ({ lesson: i + 1, ...d })),
    ),
  ).toEqual([
    {
      lesson: 11,
      id: "token-bucket",
      preset: "unit",
      sectionId: manifest.lessons[10]!.sections.find(
        (s) => s.role === "example",
      )!.id,
    },
    {
      lesson: 12,
      id: "token-bucket",
      preset: "weighted",
      sectionId: manifest.lessons[11]!.sections.find(
        (s) => s.role === "example",
      )!.id,
    },
  ]);
});
