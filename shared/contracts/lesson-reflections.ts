import { z } from "zod";
import { SaveNoteCommandSchema, SaveNoteResultSchema } from "./lesson-notes.js";

/** Each reflection prompt has its own revision within the lesson workspace. */
export const SaveReflectionCommandSchema = SaveNoteCommandSchema.extend({
  itemId: SaveNoteCommandSchema.shape.lessonId,
});
export type SaveReflectionCommand = z.infer<typeof SaveReflectionCommandSchema>;

const success = SaveNoteResultSchema.options[0];
export const SaveReflectionResultSchema = z.discriminatedUnion("ok", [
  success.extend({
    data: success.shape.data.extend({
      itemId: SaveReflectionCommandSchema.shape.itemId,
    }),
  }),
  SaveNoteResultSchema.options[1],
]);
export type SaveReflectionResult = z.infer<typeof SaveReflectionResultSchema>;
