import { z } from "zod";
import { RevisionSchema } from "./common.js";
import {
  StartLessonCommandSchema,
  StartLessonResultSchema,
} from "./start-lesson.js";

const recordCommand = StartLessonCommandSchema.omit({ sectionId: true }).extend(
  {
    expectedRevision: RevisionSchema,
  },
);
export const SetLessonStatusCommandSchema = recordCommand.extend({
  status: z.enum(["not_started", "in_progress", "completed"]),
});
export const SetReviewFlagCommandSchema = recordCommand
  .omit({ versionId: true })
  .extend({
    needsReview: z.boolean(),
  });
export type SetLessonStatusCommand = z.infer<
  typeof SetLessonStatusCommandSchema
>;
export type SetReviewFlagCommand = z.infer<typeof SetReviewFlagCommandSchema>;
export type ProgressOperation = "set_lesson_status" | "set_review_flag";
export type ProgressCommand = SetLessonStatusCommand | SetReviewFlagCommand;

const success = StartLessonResultSchema.options[0];
const failure = StartLessonResultSchema.options[1];
export const LessonProgressResultSchema = z.discriminatedUnion("ok", [
  success.extend({
    data: success.shape.data.extend({
      status: z.enum(["not_started", "in_progress", "completed"]),
      lastLessonId: StartLessonCommandSchema.shape.lessonId.nullable(),
    }),
  }),
  failure.extend({
    error: failure.shape.error.extend({
      code: z.enum([...failure.shape.error.shape.code.options, "CONFLICT"]),
    }),
  }),
]);
export type LessonProgressResult = z.infer<typeof LessonProgressResultSchema>;
