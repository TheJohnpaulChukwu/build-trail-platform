import { z } from "zod";
import {
  SaveReflectionCommandSchema,
  SaveReflectionResultSchema,
} from "./lesson-reflections.js";

/** Save one explicit checklist value; independent items have independent revisions. */
export const SetChecklistCommandSchema = SaveReflectionCommandSchema.omit({
  body: true,
}).extend({ checked: z.boolean() });
export type SetChecklistCommand = z.infer<typeof SetChecklistCommandSchema>;

const success = SaveReflectionResultSchema.options[0];
export const SetChecklistResultSchema = z.discriminatedUnion("ok", [
  success.extend({ data: success.shape.data.extend({ checked: z.boolean() }) }),
  SaveReflectionResultSchema.options[1],
]);
export type SetChecklistResult = z.infer<typeof SetChecklistResultSchema>;
