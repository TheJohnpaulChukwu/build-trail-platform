import { z } from "zod";
import {
  SetReviewFlagCommandSchema,
  LessonProgressResultSchema,
} from "./lesson-progress.js";

export const NOTE_MAX_CODE_POINTS = 50_000;
export const NOTE_MAX_UTF8_BYTES = 200_000;

/** Preserve exact text; reject characters PostgreSQL cannot represent. */
export const TextBodySchema = z
  .string()
  .refine(
    (value) => !value.includes("\u0000") && !/[\uD800-\uDFFF]/u.test(value),
    "Text must be valid Unicode without NUL",
  )
  .refine(
    (value) => [...value].length <= NOTE_MAX_CODE_POINTS,
    "Text exceeds character limit",
  )
  .refine(
    (value) =>
      new TextEncoder().encode(value).byteLength <= NOTE_MAX_UTF8_BYTES,
    "Text exceeds byte limit",
  );
export const SaveNoteCommandSchema = SetReviewFlagCommandSchema.omit({
  needsReview: true,
}).extend({ body: TextBodySchema });
export type SaveNoteCommand = z.infer<typeof SaveNoteCommandSchema>;

const success = LessonProgressResultSchema.options[0];
export const SaveNoteResultSchema = z.discriminatedUnion("ok", [
  success.extend({
    data: success.shape.data.pick({
      courseId: true,
      lessonId: true,
      workspaceEpoch: true,
      workspaceRevision: true,
      revision: true,
      updatedAt: true,
    }),
  }),
  LessonProgressResultSchema.options[1],
]);
export type SaveNoteResult = z.infer<typeof SaveNoteResultSchema>;
