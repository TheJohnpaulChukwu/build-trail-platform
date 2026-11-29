import { z } from "zod";
import { RevisionSchema } from "./common.js";
import { StartLessonCommandSchema } from "./start-lesson.js";
import { LessonProgressResultSchema } from "./lesson-progress.js";

const uuid = StartLessonCommandSchema.shape.lessonId;
export const TouchResumeCommandSchema = StartLessonCommandSchema.extend({
  sectionId: uuid.nullable(),
});
export const SaveNavigationCommandSchema = StartLessonCommandSchema.omit({
  lessonId: true,
  sectionId: true,
}).extend({
  expandedMilestoneIds: z
    .array(uuid)
    .max(50)
    .refine((ids) => new Set(ids).size === ids.length),
  expectedNavigationRevision: RevisionSchema,
});
const success = LessonProgressResultSchema.options[0];
export const NavigationResultSchema = z.discriminatedUnion("ok", [
  success.extend({
    data: success.shape.data
      .pick({
        courseId: true,
        versionId: true,
        workspaceEpoch: true,
        workspaceRevision: true,
        navigationRevision: true,
        lastLessonId: true,
        lastSectionId: true,
        expandedMilestoneIds: true,
      })
      .extend({ lastActivityAt: z.iso.datetime().nullable() }),
  }),
  LessonProgressResultSchema.options[1],
]);
export type TouchResumeCommand = z.infer<typeof TouchResumeCommandSchema>;
export type SaveNavigationCommand = z.infer<typeof SaveNavigationCommandSchema>;
export type NavigationResult = z.infer<typeof NavigationResultSchema>;
