import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  manifestSchema,
  parseManifestJson,
  validateIdentityHistory,
} from "../../../shared/contracts/content/manifest.js";
const source = (name = "two-lessons") =>
  readFileSync(`backend/tests/fixtures/content/${name}/manifest.json`, "utf8");
const fixture = () => JSON.parse(source());
describe("bounded content manifests", () => {
  it.each(["one-lesson", "two-lessons"])(
    "accepts the generic %s fixture",
    (name) => {
      expect(parseManifestJson(source(name)).course.prerequisites).toEqual([]);
    },
  );
  it.each(["1.2", "01.2.3", "1.2.3-beta", "1.2.3+build", "v1.2.3"])(
    "rejects noncanonical version %s",
    (version) => {
      expect(manifestSchema.safeParse({ ...fixture(), version }).success).toBe(
        false,
      );
    },
  );
  it.each([
    "../outside.md",
    "lessons/../01.md",
    "/lessons/01.md",
    "lessons\\01.md",
    "lessons//01.md",
    "lessons/%2e%2e/01.md",
    "C:/01.md",
    "lessons/01.md#fragment",
    "lessons/a\0.md",
    "references/01.md",
  ])("rejects unsafe lesson path %s", (path) => {
    const value = fixture();
    value.lessons[0].path = path;
    expect(manifestSchema.safeParse(value).success).toBe(false);
  });
  it.each([
    (v: ReturnType<typeof fixture>) => {
      v.extra = true;
    },
    (v: ReturnType<typeof fixture>) => {
      v.course.title = " ";
    },
    (v: ReturnType<typeof fixture>) => {
      v.course.unknown = 1;
    },
    (v: ReturnType<typeof fixture>) => {
      v.course.estimatedHours = { min: 4, max: 2 };
    },
    (v: ReturnType<typeof fixture>) => {
      v.course.tools = null;
    },
    (v: ReturnType<typeof fixture>) => {
      v.course.id = "ABCDEF00-0000-4000-8000-000000000001";
    },
    (v: ReturnType<typeof fixture>) => {
      v.lessons[0].visuals[0].data.rows = [["missing column"]];
    },
    (v: ReturnType<typeof fixture>) => {
      v.lessons[0].visuals[0].data.script = "run()";
    },
    (v: ReturnType<typeof fixture>) => {
      v.lessons[0].visuals[0].rendererId = "unregistered";
    },
    (v: ReturnType<typeof fixture>) => {
      v.starter.files[0].license = { kind: "open-license", statement: "x" };
    },
    (v: ReturnType<typeof fixture>) => {
      v.starter.files[0].sha256 = "A".repeat(64);
    },
    (v: ReturnType<typeof fixture>) => {
      v.lessons[0].newTools = Array(21).fill("x");
    },
  ])("rejects malformed or unknown manifest fields %#", (mutate) => {
    const value = fixture();
    mutate(value);
    expect(manifestSchema.safeParse(value).success).toBe(false);
  });
  it.each([
    (v: ReturnType<typeof fixture>) => {
      v.lessons[1].id = v.lessons[0].id;
    },
    (v: ReturnType<typeof fixture>) => {
      v.lessons[1].slug = v.lessons[0].slug;
    },
    (v: ReturnType<typeof fixture>) => {
      v.lessons[1].path = "lessons/01.MD";
    },
    (v: ReturnType<typeof fixture>) => {
      v.milestones[0].lessonIds.push(v.lessons[0].id);
    },
    (v: ReturnType<typeof fixture>) => {
      v.milestones[0].lessonIds.pop();
    },
    (v: ReturnType<typeof fixture>) => {
      v.milestones[0].lessonIds[0] = v.course.id;
    },
    (v: ReturnType<typeof fixture>) => {
      v.lessons[0].prerequisiteLessonIds = [v.lessons[1].id];
    },
    (v: ReturnType<typeof fixture>) => {
      v.lessons[1].prerequisiteLessonIds = [v.course.id];
    },
    (v: ReturnType<typeof fixture>) => {
      v.lessons[1].prerequisiteLessonIds.push(v.lessons[0].id);
    },
    (v: ReturnType<typeof fixture>) => {
      v.lessons[0].visuals[0].sectionId = v.lessons[1].sections[0].id;
    },
    (v: ReturnType<typeof fixture>) => {
      v.lessons[0].sections.push({
        ...v.lessons[1].sections[0],
        id: "00000000-0000-4000-8000-000000009999",
      });
    },
    (v: ReturnType<typeof fixture>) => {
      v.starter.readme = "starter/missing.md";
    },
  ])("rejects dangling, duplicate or out-of-order identities %#", (mutate) => {
    const value = fixture();
    mutate(value);
    expect(manifestSchema.safeParse(value).success).toBe(false);
  });
  it("bounds raw bytes and nesting before validation", () => {
    expect(() => parseManifestJson(" ".repeat(262145))).toThrow();
    expect(() =>
      parseManifestJson("[".repeat(13) + "0" + "]".repeat(13)),
    ).toThrow();
    expect(() => parseManifestJson("\ufeff" + source())).toThrow();
    expect(() => parseManifestJson("{")).toThrow();
  });
  it("validates immutable identity parent/kind without treating title edits as new identities", () => {
    const value = parseManifestJson(source());
    const lesson = value.lessons[0]!;
    const history = [
      {
        id: lesson.id,
        kind: "lesson" as const,
        courseId: value.course.id,
        parentId: value.course.id,
      },
    ];
    expect(validateIdentityHistory(value, history)).toEqual([]);
    expect(
      validateIdentityHistory(value, [{ ...history[0]!, kind: "reference" }]),
    ).not.toEqual([]);
    expect(
      validateIdentityHistory(value, [
        { ...history[0]!, courseId: "00000000-0000-4000-8000-000000009999" },
      ]),
    ).not.toEqual([]);
  });
});

describe("manifest optional fields and registry bounds", () => {
  it("accepts declared optional metadata, open licenses and typed demo bindings", () => {
    const value = fixture();
    value.course.learningOutcomes = ["Explain a result"];
    value.course.tools = ["Python"];
    value.course.estimatedHours = { min: 1, max: 2 };
    value.lessons[0].estimatedMinutes = 20;
    value.lessons[0].demos = [
      {
        id: "token-bucket",
        sectionId: value.lessons[0].sections[0].id,
        preset: "weighted",
      },
    ];
    value.starter.license = {
      kind: "open-license",
      statement: "Test licence",
      sourceUrl: "https://example.test/license",
      licenseId: "MIT",
    };
    expect(manifestSchema.safeParse(value).success).toBe(true);
  });
  it.each([
    "https://user:password@example.test/license",
    "http://example.test/license",
    "javascript:alert(1)",
  ])("rejects unsafe licence URL %s", (sourceUrl) => {
    const value = fixture();
    value.starter.license.sourceUrl = sourceUrl;
    expect(manifestSchema.safeParse(value).success).toBe(false);
  });
  it.each([
    (value: ReturnType<typeof fixture>) => {
      value.lessons.reverse();
    },
    (value: ReturnType<typeof fixture>) => {
      value.lessons[0].sections = [];
    },
    (value: ReturnType<typeof fixture>) => {
      value.lessons[0].checklist = [];
    },
    (value: ReturnType<typeof fixture>) => {
      value.lessons[0].reflections = [];
    },
    (value: ReturnType<typeof fixture>) => {
      value.lessons[0].visuals = [];
    },
    (value: ReturnType<typeof fixture>) => {
      value.references = [];
    },
    (value: ReturnType<typeof fixture>) => {
      value.starter.files = [];
    },
    (value: ReturnType<typeof fixture>) => {
      value.lessons[0].path = `lessons/${"🚀".repeat(60)}.md`;
    },
    (value: ReturnType<typeof fixture>) => {
      value.lessons[0].demos = [
        {
          id: "token-bucket",
          sectionId: value.lessons[0].sections[0].id,
          preset: "boundary",
        },
      ];
    },
    (value: ReturnType<typeof fixture>) => {
      value.lessons[0].demos = [
        {
          id: "window-comparison",
          sectionId: value.course.id,
          preset: "boundary",
        },
      ];
    },
    (value: ReturnType<typeof fixture>) => {
      value.course.title = "🚀".repeat(161);
    },
  ])(
    "rejects invalid cardinality, Unicode bounds and registry relationships %#",
    (mutate) => {
      const value = fixture();
      mutate(value);
      expect(manifestSchema.safeParse(value).success).toBe(false);
    },
  );
  it("accepts Unicode character-limit text without counting UTF-16 halves as characters", () => {
    const value = fixture();
    value.course.title = "🚀".repeat(160);
    expect(manifestSchema.safeParse(value).success).toBe(true);
  });
  it("requires image MIME and extension consistency", () => {
    const value = fixture();
    value.assets = [
      {
        id: "00000000-0000-4000-8000-000000009999",
        path: "images/plot.png",
        mime: "image/png",
        sha256: "a".repeat(64),
        purpose: "Static fixture",
        license: value.starter.license,
      },
    ];
    expect(manifestSchema.safeParse(value).success).toBe(true);
    value.assets[0].mime = "image/jpeg";
    expect(manifestSchema.safeParse(value).success).toBe(false);
    value.assets[0].path = "images/plot.jpg";
    expect(manifestSchema.safeParse(value).success).toBe(true);
  });
  it("counts declared directories against archive-entry ceiling", () => {
    const value = fixture();
    value.assets = Array.from({ length: 100 }, (_, index) => ({
      id: `00000000-0000-4000-8000-${String(9000 + index).padStart(12, "0")}`,
      path: `images/folder-${index}/plot.png`,
      mime: "image/png",
      sha256: "a".repeat(64),
      purpose: "Static fixture",
      license: value.starter.license,
    }));
    expect(manifestSchema.safeParse(value).success).toBe(false);
  });
  it.each(["kind", "courseId", "parentId"] as const)(
    "rejects any conflicting prior %s regardless of history row order",
    (field) => {
      const value = parseManifestJson(source());
      const lesson = value.lessons[0]!;
      const matching = {
        id: lesson.id,
        kind: "lesson" as const,
        courseId: value.course.id,
        parentId: value.course.id,
      };
      const conflicting = {
        ...matching,
        ...(field === "kind"
          ? { kind: "reference" as const }
          : { [field]: "00000000-0000-4000-8000-000000009999" }),
      };
      expect(validateIdentityHistory(value, [conflicting, matching])).toEqual([
        lesson.id,
      ]);
      expect(validateIdentityHistory(value, [matching, conflicting])).toEqual([
        lesson.id,
      ]);
      expect(validateIdentityHistory(value, [matching, matching])).toEqual([]);
    },
  );
  it("rejects item identity movement between parent lessons", () => {
    const value = parseManifestJson(source());
    const first = value.lessons[0]!;
    const second = value.lessons[1]!;
    expect(
      validateIdentityHistory(value, [
        {
          id: first.sections[0]!.id,
          kind: "section",
          courseId: value.course.id,
          parentId: second.id,
        },
      ]),
    ).toHaveLength(1);
  });
});
