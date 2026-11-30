import { expect, it } from "vitest";
import {
  parseContentQuery,
  OutlineSchema,
} from "../../../shared/contracts/content/read.js";
import { AstSchema } from "../../../shared/contracts/content/ast.js";
const id = "11111111-1111-4111-8111-111111111111";
it("requires explicit version pins and strict bounded query parameters", () => {
  expect(
    parseContentQuery(
      "outline",
      new URLSearchParams({ courseId: id, versionId: id }),
    ),
  ).toEqual({ kind: "outline", courseId: id, versionId: id });
  for (const query of [
    "courseId=" + id,
    `courseId=${id}&versionId=${id}&versionId=${id}`,
    `courseId=${id}&versionId=${id}&userId=${id}`,
  ])
    expect(() =>
      parseContentQuery("outline", new URLSearchParams(query)),
    ).toThrow();
  for (const query of [
    "limit=0",
    "limit=51",
    "limit=1.5",
    "limit=01",
    "after=bad",
    "surprise=x",
  ])
    expect(() =>
      parseContentQuery("courses", new URLSearchParams(query)),
    ).toThrow();
  expect(parseContentQuery("courses", new URLSearchParams())).toEqual({
    kind: "courses",
    limit: 20,
  });
});
it("rejects unsafe or unsupported stored AST before rendering", () => {
  for (const block of [
    { type: "html", value: "<script>" },
    {
      type: "paragraph",
      inlines: [
        { type: "link", destination: "javascript:alert(1)", children: [] },
      ],
    },
    { type: "image", assetId: id, alt: "a", onload: "bad" },
  ])
    expect(
      AstSchema.safeParse({ schemaVersion: 1, blocks: [block] }).success,
    ).toBe(false);
  let value: unknown = { type: "thematicBreak" };
  for (let i = 0; i < 40; i++) value = { type: "blockquote", blocks: [value] };
  expect(
    AstSchema.safeParse({ schemaVersion: 1, blocks: [value] }).success,
  ).toBe(false);
});
it("rejects outlines with lessons outside their milestone set", () => {
  expect(
    OutlineSchema.safeParse({
      courseId: id,
      versionId: id,
      milestones: [],
      lessons: [
        {
          lessonId: id,
          milestoneId: id,
          slug: "lesson",
          title: "Lesson",
          position: 0,
          required: true,
        },
      ],
      references: [],
    }).success,
  ).toBe(false);
});

import { createSupabaseContentAccess } from "../../src/adapters/supabase/content-access.js";
import type { ContentQuery } from "../../../shared/contracts/content/read.js";
const config = {
  supabaseUrl: "http://127.0.0.1:54321",
  supabasePublishableKey: "public-test-key",
};
const queries: ContentQuery[] = [
  { kind: "courses", limit: 20 },
  { kind: "course", slug: "course" },
  { kind: "outline", courseId: id, versionId: id },
  { kind: "lesson", courseId: id, versionId: id, slug: "lesson" },
  { kind: "reference", courseId: id, versionId: id, slug: "reference" },
];
it("fails closed for provider errors, malformed responses and aborted reads", async () => {
  for (const query of queries) {
    for (const payload of [null, {}, [{ privateNotes: "never expose" }]]) {
      const reader = createSupabaseContentAccess(config, async () =>
        Response.json(payload),
      );
      const result = await reader.read(query, new AbortController().signal);
      expect(result.kind).not.toBe("success");
    }
    const unavailable = createSupabaseContentAccess(config, async () =>
      Response.json({ code: "42501", message: "secret" }, { status: 403 }),
    );
    expect(await unavailable.read(query, new AbortController().signal)).toEqual(
      { kind: "unavailable" },
    );
  }
  const reader = createSupabaseContentAccess(config, async () => {
    throw new Error("network unavailable");
  });
  expect(await reader.read(queries[0]!, new AbortController().signal)).toEqual({
    kind: "unavailable",
  });
  expect(await reader.read(queries[0]!, AbortSignal.abort())).toEqual({
    kind: "unavailable",
  });
});
it("rejects missing or mismatched reference pins and invalid mapped lesson ranges", async () => {
  const ast = {
    schemaVersion: 1,
    blocks: [
      { type: "heading", level: 2, text: "Heading", anchor: "heading" },
      { type: "paragraph", inlines: [{ type: "text", value: "Body" }] },
    ],
  };
  const reader = createSupabaseContentAccess(config, async () =>
    Response.json({
      courseId: id,
      versionId: "22222222-2222-4222-8222-222222222222",
      referenceId: id,
      slug: "reference",
      title: "Reference",
      ast,
      anchors: ["heading"],
    }),
  );
  expect(await reader.read(queries[4]!, new AbortController().signal)).toEqual({
    kind: "unavailable",
  });
  const { LessonSchema } =
    await import("../../../shared/contracts/content/read.js");
  const lesson = {
    courseId: id,
    versionId: id,
    lessonId: id,
    milestoneId: id,
    slug: "lesson",
    title: "Lesson",
    position: 0,
    required: true,
    ast,
    sections: [{ id, anchor: "heading", start: 0, end: 2 }],
    items: [
      {
        itemId: id,
        kind: "section",
        label: "Heading",
        position: 0,
        anchor: "heading",
      },
    ],
  };
  expect(LessonSchema.safeParse(lesson).success).toBe(true);
  for (const sections of [
    [],
    [{ id, anchor: "heading", start: 1, end: 2 }],
    [{ id, anchor: "wrong", start: 0, end: 2 }],
    [{ id, anchor: "heading", start: 0, end: 3 }],
  ])
    expect(LessonSchema.safeParse({ ...lesson, sections }).success).toBe(false);
});
it("bounds AST size and node counts and validates external/internal link destinations", () => {
  const paragraph = (destination: string) => ({
    type: "paragraph",
    inlines: [
      {
        type: "link",
        destination,
        children: [{ type: "text", value: "Link" }],
      },
    ],
  });
  for (const destination of [
    `lesson:${id}#heading`,
    `reference:${id}`,
    `asset:${id}`,
    "https://example.com/reference",
  ])
    expect(
      AstSchema.safeParse({
        schemaVersion: 1,
        blocks: [paragraph(destination)],
      }).success,
    ).toBe(true);
  for (const destination of ["https://user:password@example.com", "not a URL"])
    expect(
      AstSchema.safeParse({
        schemaVersion: 1,
        blocks: [paragraph(destination)],
      }).success,
    ).toBe(false);
  expect(
    AstSchema.safeParse({
      schemaVersion: 1,
      blocks: Array(50_001).fill({ type: "thematicBreak" }),
    }).success,
  ).toBe(false);
  expect(
    AstSchema.safeParse({
      schemaVersion: 1,
      blocks: [
        {
          type: "paragraph",
          inlines: [{ type: "text", value: "a".repeat(4_194_305) }],
        },
      ],
    }).success,
  ).toBe(false);
  expect(() =>
    parseContentQuery("courses", new URLSearchParams("__proto__=bad")),
  ).toThrow();
});

it("orders outlines deterministically and rejects a mismatched outline version", async () => {
  const other = "22222222-2222-4222-8222-222222222222";
  const body = {
    courseId: id,
    versionId: id,
    milestones: [
      { milestoneId: other, title: "Second", position: 1 },
      { milestoneId: id, title: "First", position: 0 },
    ],
    lessons: [
      {
        lessonId: other,
        milestoneId: other,
        slug: "second",
        title: "Second",
        position: 1,
        required: true,
      },
      {
        lessonId: id,
        milestoneId: id,
        slug: "first",
        title: "First",
        position: 0,
        required: true,
      },
    ],
    references: [
      { referenceId: other, slug: "z-reference", title: "Z" },
      { referenceId: id, slug: "a-reference", title: "A" },
    ],
  };
  const reader = createSupabaseContentAccess(config, async () =>
    Response.json(body),
  );
  const result = await reader.read(queries[2]!, new AbortController().signal);
  expect(result.kind).toBe("success");
  if (result.kind !== "success" || !("milestones" in result.data))
    throw new Error("Expected outline");
  expect(result.data.milestones.map((m) => m.position)).toEqual([0, 1]);
  expect(result.data.lessons.map((l) => l.position)).toEqual([0, 1]);
  expect(result.data.references.map((r) => r.slug)).toEqual([
    "a-reference",
    "z-reference",
  ]);
  body.versionId = other;
  expect(await reader.read(queries[2]!, new AbortController().signal)).toEqual({
    kind: "unavailable",
  });
});
