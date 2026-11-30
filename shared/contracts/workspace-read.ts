import { z } from "zod";
import { RevisionSchema } from "./common.js";
import { StartLessonCommandSchema } from "./start-lesson.js";

const uuid = StartLessonCommandSchema.shape.courseId;
/** A self-only workspace snapshot; reading virtual defaults never enrolls a user. */
export const WorkspaceDescriptorSchema = z
  .strictObject({
    courseId: uuid,
    versionId: uuid,
    workspaceEpoch: RevisionSchema,
    workspaceRevision: RevisionSchema,
    navigationRevision: RevisionSchema,
    lastLessonId: uuid.nullable(),
    lastSectionId: uuid.nullable(),
    expandedMilestoneIds: z
      .array(uuid)
      .max(50)
      .refine((ids) => new Set(ids).size === ids.length),
    lastActivityAt: z.iso.datetime().nullable(),
  })
  .refine(
    (value) => value.lastSectionId === null || value.lastLessonId !== null,
  );
export type WorkspaceDescriptor = z.infer<typeof WorkspaceDescriptorSchema>;

export const WorkspaceReadQuerySchema = z.strictObject({ courseId: uuid });
