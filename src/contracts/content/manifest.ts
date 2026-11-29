import { z } from "zod";

export const manifestLimits = Object.freeze({
  bytes: 256 * 1024,
  depth: 12,
  entries: 200,
  pathBytes: 240,
});
const encoder = new TextEncoder();
const text = (max: number) =>
  z
    .string()
    .max(max * 2)
    .refine(
      (value) =>
        value.trim().length > 0 &&
        !value.includes("\0") &&
        [...value].length <= max,
      "Expected bounded nonempty text",
    );
const uuid = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
const slug = (max = 80) =>
  z
    .string()
    .min(1)
    .max(max)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const hash = z.string().regex(/^[0-9a-f]{64}$/);
export const versionLabelSchema = z
  .string()
  .max(80)
  .regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
const safePath = z
  .string()
  .min(1)
  .max(manifestLimits.pathBytes)
  .refine(
    (value) =>
      encoder.encode(value).byteLength <= manifestLimits.pathBytes &&
      !/[\\:%?#]/.test(value) &&
      [...value].every(
        (character) =>
          character.charCodeAt(0) > 31 && character.charCodeAt(0) !== 127,
      ) &&
      value
        .split("/")
        .every((part) => part.length > 0 && part !== "." && part !== ".."),
    "Expected a safe relative POSIX path",
  );
const pathFor = (prefix: string, extensions: readonly string[]) =>
  safePath.refine(
    (value) =>
      value.startsWith(`${prefix}/`) &&
      extensions.some((ext) => value.endsWith(`.${ext}`)),
    "Unexpected file directory or extension",
  );
const lessonPath = pathFor("lessons", ["md"]);
const referencePath = pathFor("references", ["md"]);
const starterPath = pathFor("starter", [
  "py",
  "sh",
  "txt",
  "md",
  "json",
  "toml",
  "yaml",
  "yml",
]);
const httpsUrl = z
  .string()
  .max(2048)
  .url()
  .refine((value) => {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  }, "Expected HTTPS URL without credentials");
const licenseSchema = z
  .strictObject({
    kind: z.enum(["original", "permission", "open-license"]),
    statement: text(2000),
    sourceUrl: httpsUrl.optional(),
    licenseId: text(80).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "open-license" && (!value.sourceUrl || !value.licenseId))
      ctx.addIssue({
        code: "custom",
        message: "Open licenses require sourceUrl and licenseId",
      });
  });
export const courseMetadataSchema = z.strictObject({
  learningOutcomes: z.array(text(300)).min(1).max(20).optional(),
  tools: z.array(text(120)).min(1).max(20).optional(),
  estimatedHours: z
    .strictObject({
      min: z.number().positive().max(2000),
      max: z.number().positive().max(2000),
    })
    .refine(
      (value) => value.min <= value.max,
      "Minimum estimate exceeds maximum",
    )
    .optional(),
});
const courseSchema = z.strictObject({
  id: uuid,
  slug: slug(),
  title: text(160),
  summary: text(1200),
  language: text(40),
  prerequisites: z.array(text(300)).max(20),
  ...courseMetadataSchema.shape,
});
const referenceSectionSchema = z.strictObject({
  id: uuid,
  anchor: slug(100),
  heading: text(200),
});
const sectionSchema = referenceSectionSchema.extend({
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
});
// These bindings describe documented teaching presets, not executable renderers.
const demoSchema = z.discriminatedUnion("id", [
  z.strictObject({
    id: z.literal("window-comparison"),
    sectionId: uuid,
    preset: z.enum(["boundary", "retained-log"]),
  }),
  z.strictObject({
    id: z.literal("token-bucket"),
    sectionId: uuid,
    preset: z.enum(["unit", "weighted"]),
  }),
  z.strictObject({
    id: z.literal("concurrency-race"),
    sectionId: uuid,
    preset: z.enum(["unsafe", "atomic"]),
  }),
]);
// Foundation fixture registry only. New visual families require their own schema.
const ledgerSchema = z
  .strictObject({
    columns: z.array(text(120)).min(1).max(12),
    rows: z.array(z.array(text(1000)).min(1).max(12)).max(200),
  })
  .refine(
    (value) => value.rows.every((row) => row.length === value.columns.length),
    "Ledger row width differs from columns",
  );
const visualSchema = z.strictObject({
  id: uuid,
  rendererId: z.literal("state-ledger"),
  sectionId: uuid,
  sourceExample: text(1000),
  caption: text(1000),
  alternative: text(4000),
  data: ledgerSchema,
});
const lessonSchema = z.strictObject({
  id: uuid,
  slug: slug(),
  title: text(160),
  path: lessonPath,
  required: z.boolean(),
  prerequisiteLessonIds: z.array(uuid).max(199),
  newTools: z.array(text(120)).max(20),
  verification: z.enum(["learner-authored", "supplied-tests", "mixed"]),
  sections: z.array(sectionSchema).min(1).max(80),
  checklist: z
    .array(z.strictObject({ id: uuid, label: text(500) }))
    .min(1)
    .max(20),
  reflections: z
    .array(z.strictObject({ id: uuid, prompt: text(2000) }))
    .min(1)
    .max(10),
  demos: z.array(demoSchema).max(3),
  visuals: z.array(visualSchema).min(1).max(10),
  estimatedMinutes: z.number().int().min(1).max(10000).optional(),
});
const manifestStructure = z.strictObject({
  schemaVersion: z.literal(1),
  course: courseSchema,
  version: versionLabelSchema,
  milestones: z
    .array(
      z.strictObject({
        id: uuid,
        title: text(160),
        lessonIds: z.array(uuid).min(1).max(200),
        summary: text(500).optional(),
      }),
    )
    .min(1)
    .max(50),
  lessons: z.array(lessonSchema).min(1).max(200),
  references: z
    .array(
      z.strictObject({
        id: uuid,
        slug: slug(),
        path: referencePath,
        title: text(160),
        sections: z.array(referenceSectionSchema).min(1).max(80),
      }),
    )
    .min(1)
    .max(50),
  assets: z
    .array(
      z.strictObject({
        id: uuid,
        path: pathFor("images", ["png", "jpg", "jpeg", "webp"]),
        mime: z.enum(["image/png", "image/jpeg", "image/webp"]),
        sha256: hash,
        purpose: text(500),
        license: licenseSchema,
        alt: text(1000).optional(),
      }),
    )
    .max(150),
  starter: z.strictObject({
    files: z
      .array(
        z.strictObject({
          id: uuid,
          path: starterPath,
          sha256: hash,
          purpose: text(500),
          license: licenseSchema,
        }),
      )
      .min(1)
      .max(150),
    readme: pathFor("starter", ["md"]),
    license: licenseSchema,
  }),
});
export type CourseManifest = z.infer<typeof manifestStructure>;
export type IdentityKind =
  | "course"
  | "milestone"
  | "lesson"
  | "section"
  | "checklist"
  | "reflection"
  | "visual"
  | "reference"
  | "asset"
  | "starter-file";
export interface ContentIdentity {
  readonly id: string;
  readonly kind: IdentityKind;
  readonly courseId: string;
  readonly parentId: string;
}
export function contentIdentities(value: CourseManifest): ContentIdentity[] {
  const courseId = value.course.id;
  const make = (
    id: string,
    kind: IdentityKind,
    parentId = courseId,
  ): ContentIdentity => ({ id, kind, courseId, parentId });
  return [
    make(courseId, "course"),
    ...value.milestones.map((item) => make(item.id, "milestone")),
    ...value.lessons.flatMap((lesson) => [
      make(lesson.id, "lesson"),
      ...lesson.sections.map((item) => make(item.id, "section", lesson.id)),
      ...lesson.checklist.map((item) => make(item.id, "checklist", lesson.id)),
      ...lesson.reflections.map((item) =>
        make(item.id, "reflection", lesson.id),
      ),
      ...lesson.visuals.map((item) => make(item.id, "visual", lesson.id)),
    ]),
    ...value.references.flatMap((reference) => [
      make(reference.id, "reference"),
      ...reference.sections.map((item) =>
        make(item.id, "section", reference.id),
      ),
    ]),
    ...value.assets.map((item) => make(item.id, "asset")),
    ...value.starter.files.map((item) => make(item.id, "starter-file")),
  ];
}
export const manifestSchema = manifestStructure.superRefine((value, ctx) => {
  const issue = (path: (string | number)[], message: string) =>
    ctx.addIssue({ code: "custom", path, message });
  const unique = (values: string[], path: (string | number)[]) => {
    if (new Set(values).size !== values.length)
      issue(path, "Duplicate identity, path or label");
  };
  unique(
    contentIdentities(value).map((item) => item.id),
    [],
  );
  unique(
    value.lessons.map((item) => item.slug),
    ["lessons"],
  );
  unique(
    value.references.map((item) => item.slug),
    ["references"],
  );
  const paths = [
    ...value.lessons,
    ...value.references,
    ...value.assets,
    ...value.starter.files,
  ].map((item) => item.path);
  unique(
    paths.map((path) => path.toLowerCase()),
    [],
  );
  const entryPaths = new Set(["manifest.json", ...paths]);
  for (const path of paths) {
    const parts = path.split("/");
    for (let index = 1; index < parts.length; index++)
      entryPaths.add(`${parts.slice(0, index).join("/")}/`);
  }
  if (entryPaths.size > manifestLimits.entries)
    issue([], "Declared bundle exceeds entry limit including directories");
  if (!value.starter.files.some((file) => file.path === value.starter.readme))
    issue(["starter", "readme"], "README is not a declared starter file");
  const order = value.milestones.flatMap((item) => item.lessonIds);
  unique(order, ["milestones"]);
  if (
    order.length !== value.lessons.length ||
    order.some((id, index) => value.lessons[index]?.id !== id)
  )
    issue(["milestones"], "Every lesson must appear once in a milestone");
  value.lessons.forEach((lesson, index) => {
    const path = ["lessons", index];
    unique(lesson.prerequisiteLessonIds, [...path, "prerequisiteLessonIds"]);
    if (
      lesson.prerequisiteLessonIds.some(
        (id) =>
          !order.includes(id) || order.indexOf(id) >= order.indexOf(lesson.id),
      )
    )
      issue(
        [...path, "prerequisiteLessonIds"],
        "Prerequisites must exist and precede the lesson",
      );
    unique(
      lesson.sections.map((section) => section.anchor),
      [...path, "sections"],
    );
    unique(
      lesson.demos.map((demo) => `${demo.id}:${demo.sectionId}:${demo.preset}`),
      [...path, "demos"],
    );
    for (const kind of ["demos", "visuals"] as const)
      lesson[kind].forEach((binding, bindingIndex) => {
        if (
          !lesson.sections.some((section) => section.id === binding.sectionId)
        )
          issue(
            [...path, kind, bindingIndex, "sectionId"],
            "Binding must reference a section in this lesson",
          );
      });
  });
  value.references.forEach((reference, index) =>
    unique(
      reference.sections.map((section) => section.anchor),
      ["references", index, "sections"],
    ),
  );
  value.assets.forEach((asset, index) => {
    const extensions =
      asset.mime === "image/jpeg" ? ["jpg", "jpeg"] : [asset.mime.slice(6)];
    if (!extensions.some((extension) => asset.path.endsWith(`.${extension}`)))
      issue(["assets", index, "mime"], "Image extension and MIME disagree");
  });
});
/** Validate bounded JSON metadata; this does not inspect files, links or ZIP bytes. */
export function parseManifestJson(input: string): CourseManifest {
  if (
    input.startsWith("\ufeff") ||
    encoder.encode(input).byteLength > manifestLimits.bytes
  )
    throw new Error("Manifest exceeds byte limit or has a BOM");
  const value: unknown = JSON.parse(input);
  const pending: { value: unknown; depth: number }[] = [{ value, depth: 1 }];
  while (pending.length) {
    const item = pending.pop();
    if (!item || !item.value || typeof item.value !== "object") continue;
    if (item.depth > manifestLimits.depth)
      throw new Error("Manifest exceeds nesting limit");
    for (const child of Object.values(item.value))
      pending.push({ value: child, depth: item.depth + 1 });
  }
  return manifestSchema.parse(value);
}
/** History is trusted persisted identity metadata, never upload-supplied authority. */
export function validateIdentityHistory(
  value: CourseManifest,
  history: readonly ContentIdentity[],
): string[] {
  const current = contentIdentities(value);
  const byId = new Map(current.map((item) => [item.id, item]));
  const conflicts = new Set<string>();
  for (const old of history) {
    const item = byId.get(old.id);
    if (
      item &&
      (old.kind !== item.kind ||
        old.courseId !== item.courseId ||
        old.parentId !== item.parentId)
    )
      conflicts.add(item.id);
  }
  return current
    .filter((item) => conflicts.has(item.id))
    .map((item) => item.id);
}
