import { TextBodySchema } from "./lesson-notes.js";
import { z } from "zod";
import { RevisionSchema } from "./common.js";
import { StartLessonCommandSchema } from "./start-lesson.js";
import { WorkspaceDescriptorSchema } from "./workspace-read.js";
const uuid = StartLessonCommandSchema.shape.courseId;
export const ProgressReadQuerySchema = z.strictObject({
  courseId: uuid,
  lessonId: uuid,
});
export type ProgressReadQuery = z.infer<typeof ProgressReadQuerySchema>;
export const ProgressRecordSchema = z
  .strictObject({
    lessonId: uuid,
    status: z.enum(["not_started", "in_progress", "completed"]),
    completedAt: z.iso.datetime({ offset: true }).nullable(),
    completedVersionId: uuid.nullable(),
    needsReview: z.boolean(),
    revision: RevisionSchema,
    updatedAt: z.iso.datetime({ offset: true }),
  })
  .refine((p) =>
    p.status === "completed"
      ? p.completedAt !== null && p.completedVersionId !== null
      : p.completedAt === null && p.completedVersionId === null,
  );
export const ProgressReadSchema = z.strictObject({
  workspace: WorkspaceDescriptorSchema,
  progress: ProgressRecordSchema.nullable(),
});
export type ProgressSnapshot = z.infer<typeof ProgressReadSchema>;

export const ChecklistRecordSchema = z.strictObject({
  lessonId: uuid,
  itemId: uuid,
  checked: z.boolean(),
  revision: RevisionSchema,
  updatedAt: z.iso.datetime({ offset: true }),
});
export const ChecklistReadSchema = z.strictObject({
  workspace: WorkspaceDescriptorSchema,
  answers: z.array(ChecklistRecordSchema).max(500),
});
export type ChecklistSnapshot = z.infer<typeof ChecklistReadSchema>;

export const TextRecordSchema = z.strictObject({
  lessonId: uuid,
  body: TextBodySchema,
  revision: RevisionSchema,
  updatedAt: z.iso.datetime({ offset: true }),
});
export const NoteReadSchema = z.strictObject({
  workspace: WorkspaceDescriptorSchema,
  note: TextRecordSchema.nullable(),
});
export type NoteSnapshot = z.infer<typeof NoteReadSchema>;

export const ReflectionReadQuerySchema = ProgressReadQuerySchema.extend({
  itemId: uuid,
});
export type ReflectionReadQuery = z.infer<typeof ReflectionReadQuerySchema>;
export const ReflectionReadSchema = z.strictObject({
  workspace: WorkspaceDescriptorSchema,
  answer: TextRecordSchema.extend({ itemId: uuid }).nullable(),
});
export const EvidenceReadSchema = z.strictObject({
  workspace: WorkspaceDescriptorSchema,
  evidence: TextRecordSchema.nullable(),
});
export type ReflectionSnapshot = z.infer<typeof ReflectionReadSchema>;
export type EvidenceSnapshot = z.infer<typeof EvidenceReadSchema>;

export const CourseProgressSchema = z.strictObject({
  workspace: WorkspaceDescriptorSchema,
  progress: z
    .array(ProgressRecordSchema)
    .max(200)
    .refine(
      (rows) => new Set(rows.map((row) => row.lessonId)).size === rows.length,
    ),
});
export type CourseProgressSnapshot = z.infer<typeof CourseProgressSchema>;
