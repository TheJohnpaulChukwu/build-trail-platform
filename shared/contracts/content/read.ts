import { DemoSchema } from "./demos.js";
import { VisualSchema } from "./visuals.js";
import { z } from "zod";
import { UuidSchema } from "../common.js";
import { AstSchema, SectionMappingSchema } from "./ast.js";
import { courseMetadataSchema, versionLabelSchema } from "./manifest.js";
const slug = z
  .string()
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const title = z.string().min(1).max(320);
const pin = { courseId: UuidSchema, versionId: UuidSchema };
const boundedLimit = z
  .string()
  .regex(/^[1-9]\d?$/)
  .transform(Number)
  .pipe(z.number().max(50));
const queryId = UuidSchema.transform((value) => value.toLowerCase());
const queryPin = { courseId: queryId, versionId: queryId };
const querySchemas = {
  courses: z.strictObject({
    limit: boundedLimit.default(20),
    after: queryId.optional(),
  }),
  course: z.strictObject({ slug }),
  outline: z.strictObject(queryPin),
  lesson: z.strictObject({ ...queryPin, slug }),
  reference: z.strictObject({ ...queryPin, slug }),
};
export type ContentKind = keyof typeof querySchemas;
export type ContentQuery = {
  [K in ContentKind]: { kind: K } & z.infer<(typeof querySchemas)[K]>;
}[ContentKind];
/** Reject duplicate/unknown parameters instead of silently changing the requested pin. */
export function parseContentQuery(
  kind: ContentKind,
  params: URLSearchParams,
): ContentQuery {
  const input = new Map<string, string>();
  for (const [key, value] of params) {
    if (input.has(key)) throw new Error("Duplicate query parameter");
    input.set(key, value);
  }
  switch (kind) {
    case "courses":
      return { kind, ...querySchemas.courses.parse(Object.fromEntries(input)) };
    case "course":
      return { kind, ...querySchemas.course.parse(Object.fromEntries(input)) };
    case "outline":
      return { kind, ...querySchemas.outline.parse(Object.fromEntries(input)) };
    case "lesson":
      return { kind, ...querySchemas.lesson.parse(Object.fromEntries(input)) };
    case "reference":
      return {
        kind,
        ...querySchemas.reference.parse(Object.fromEntries(input)),
      };
  }
}
export const EditionSchema = z.strictObject({
  versionId: UuidSchema,
  courseId: UuidSchema,
  version: versionLabelSchema,
  title,
  summary: z.string().min(1).max(2400),
  language: z.string().min(1).max(80),
  prerequisites: z.array(z.string().max(600)).max(20),
  metadata: courseMetadataSchema,
});
export const CourseSchema = z
  .strictObject({ courseId: UuidSchema, slug, edition: EditionSchema })
  .refine((v) => v.courseId === v.edition.courseId);
export const CatalogueSchema = z.strictObject({
  courses: z.array(CourseSchema).max(50),
  nextCursor: UuidSchema.nullable(),
});
const lessonSummary = z.strictObject({
  lessonId: UuidSchema,
  milestoneId: UuidSchema,
  slug,
  title,
  position: z.number().int().nonnegative(),
  required: z.boolean(),
});
const referenceSummary = z.strictObject({
  referenceId: UuidSchema,
  slug,
  title,
});
export const OutlineSchema = z
  .strictObject({
    ...pin,
    milestones: z
      .array(
        z.strictObject({
          milestoneId: UuidSchema,
          title,
          position: z.number().int().nonnegative(),
        }),
      )
      .max(50),
    lessons: z.array(lessonSummary).max(200),
    references: z.array(referenceSummary).max(200),
  })
  .refine((v) =>
    v.lessons.every((l) =>
      v.milestones.some((m) => m.milestoneId === l.milestoneId),
    ),
  );
const item = z.strictObject({
  itemId: UuidSchema,
  kind: z.enum(["section", "checklist", "reflection"]),
  label: z.string().min(1).max(4000),
  position: z.number().int().nonnegative(),
  anchor: z.string().max(100).nullable(),
});
export const TeachingSchema = z
  .array(
    z.strictObject({
      sectionId: UuidSchema,
      visuals: z.array(VisualSchema).max(10).default([]),
      demos: z.array(DemoSchema).max(3).default([]),
      stage: z.enum(["understand", "build", "verify", "reflect"]),
      role: z.enum([
        "objective",
        "situation",
        "explanation",
        "example",
        "task",
        "guided-exercise",
        "acceptance",
        "commands",
        "hint",
        "reflection",
        "stretch",
        "checklist",
        "milestone",
        "reference",
      ]),
    }),
  )
  .max(80);
export const LessonSchema = z
  .strictObject({
    ...pin,
    ...lessonSummary.shape,
    ast: AstSchema,
    sections: z.array(SectionMappingSchema).max(80),
    teaching: TeachingSchema.default([]),
    items: z.array(item).max(110),
  })
  .superRefine((v, ctx) => {
    if (
      v.teaching.length &&
      (v.teaching.length !== v.sections.length ||
        new Set(v.teaching.map((t) => t.sectionId)).size !==
          v.teaching.length ||
        v.teaching.some((t) => !v.sections.some((s) => s.id === t.sectionId)))
    )
      ctx.addIssue({
        code: "custom",
        message: "Invalid teaching section mapping",
      });
    const demos = v.teaching.flatMap((t) => t.demos);
    if (
      demos.length > 3 ||
      new Set(demos.map((d) => `${d.id}:${d.sectionId}:${d.preset}`)).size !==
        demos.length ||
      v.teaching.some((t) => t.demos.some((d) => d.sectionId !== t.sectionId))
    )
      ctx.addIssue({ code: "custom", message: "Invalid demo section mapping" });
    const visuals = v.teaching.flatMap((t) => t.visuals);
    if (
      visuals.length > 10 ||
      new Set(visuals.map((d) => d.id)).size !== visuals.length ||
      v.teaching.some((t) => t.visuals.some((d) => d.sectionId !== t.sectionId))
    )
      ctx.addIssue({
        code: "custom",
        message: "Invalid visual section mapping",
      });
    let end = 0;
    for (const section of v.sections) {
      const heading = v.ast.blocks[section.start];
      if (
        section.start !== end ||
        section.end <= section.start ||
        section.end > v.ast.blocks.length ||
        heading?.type !== "heading" ||
        heading.anchor !== section.anchor ||
        !v.items.some(
          (i) =>
            i.kind === "section" &&
            i.itemId === section.id &&
            i.anchor === section.anchor,
        )
      )
        ctx.addIssue({ code: "custom", message: "Invalid section mapping" });
      end = section.end;
    }
    if (end !== v.ast.blocks.length)
      ctx.addIssue({ code: "custom", message: "Unmapped content" });
  });
export const ReferenceSchema = z
  .strictObject({
    ...pin,
    ...referenceSummary.shape,
    ast: AstSchema,
    anchors: z.array(z.string().max(100)).max(80),
  })
  .refine((v) =>
    v.anchors.every((a) =>
      v.ast.blocks.some((b) => b.type === "heading" && b.anchor === a),
    ),
  );
export type ContentResponse =
  | z.infer<typeof CatalogueSchema>
  | z.infer<typeof CourseSchema>
  | z.infer<typeof OutlineSchema>
  | z.infer<typeof LessonSchema>
  | z.infer<typeof ReferenceSchema>;
