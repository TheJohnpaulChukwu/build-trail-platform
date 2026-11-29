import { z } from "zod";
import { RevisionSchema } from "./common.js";

// Stable content identifiers use PostgreSQL's canonical lowercase UUID spelling.
const canonicalUuid = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
const timestamp = z.iso.datetime();
export const StartLessonCommandSchema = z.strictObject({
  schemaVersion: z.literal(1),
  mutationId: canonicalUuid,
  courseId: canonicalUuid,
  expectedWorkspaceEpoch: RevisionSchema,
  versionId: canonicalUuid,
  lessonId: canonicalUuid,
  sectionId: canonicalUuid.optional(),
});
export type StartLessonCommand = z.infer<typeof StartLessonCommandSchema>;

export const StartLessonResultSchema = z.discriminatedUnion("ok", [
  z.strictObject({
    ok: z.literal(true),
    mutationId: canonicalUuid,
    requestId: canonicalUuid,
    replayed: z.boolean(),
    workspaceChanged: z.boolean(),
    currentWorkspaceEpoch: RevisionSchema.optional(),
    data: z.strictObject({
      courseId: canonicalUuid,
      versionId: canonicalUuid,
      lessonId: canonicalUuid,
      workspaceEpoch: RevisionSchema,
      workspaceRevision: RevisionSchema,
      navigationRevision: RevisionSchema,
      lastLessonId: canonicalUuid,
      lastSectionId: canonicalUuid.nullable(),
      expandedMilestoneIds: z.array(canonicalUuid).max(50),
      status: z.enum(["in_progress", "completed"]),
      completedAt: timestamp.nullable(),
      completedVersionId: canonicalUuid.nullable(),
      needsReview: z.boolean(),
      revision: RevisionSchema,
      updatedAt: timestamp,
    }),
  }),
  z.strictObject({
    ok: z.literal(false),
    error: z.strictObject({
      code: z.enum([
        "UNAUTHENTICATED",
        "FORBIDDEN",
        "INVALID_INPUT",
        "NOT_FOUND",
        "WORKSPACE_CHANGED",
        "IDEMPOTENCY_MISMATCH",
        "QUOTA_EXCEEDED",
        "RATE_LIMITED",
        "RETRYABLE_FAILURE",
      ]),
      message: z.string().min(1).max(200),
      requestId: canonicalUuid,
      currentWorkspaceEpoch: RevisionSchema.optional(),
      retryAfterSeconds: z.number().int().min(1).max(60).optional(),
    }),
  }),
]);
export type StartLessonResult = z.infer<typeof StartLessonResultSchema>;
