import { z } from "zod";
import { DisplayNameSchema, RevisionSchema } from "./common.js";
import { AccountContextSchema } from "./identity.js";
import { StartLessonCommandSchema } from "./start-lesson.js";

const uuid = StartLessonCommandSchema.shape.mutationId;
const envelope = z.strictObject({
  schemaVersion: z.literal(1),
  mutationId: uuid,
});
const preferences = AccountContextSchema.shape.preferences;
export const SavePreferencesCommandSchema = envelope.extend({
  expectedRevision: RevisionSchema,
  patch: preferences
    .omit({ revision: true })
    .partial()
    .refine(
      (patch) => Object.keys(patch).length > 0,
      "Preference patch must not be empty",
    ),
});
export const SaveProfileNameCommandSchema = envelope.extend({
  displayName: DisplayNameSchema,
});
const success = z.strictObject({
  ok: z.literal(true),
  mutationId: uuid,
  requestId: uuid,
  replayed: z.boolean(),
});
const failure = z.strictObject({
  ok: z.literal(false),
  error: z.strictObject({
    code: z.enum([
      "UNAUTHENTICATED",
      "FORBIDDEN",
      "INVALID_INPUT",
      "CONFLICT",
      "IDEMPOTENCY_MISMATCH",
      "RATE_LIMITED",
      "RETRYABLE_FAILURE",
    ]),
    message: z.string().min(1).max(200),
    requestId: uuid,
    retryAfterSeconds: z.number().int().min(1).max(60).optional(),
  }),
});
export const SavePreferencesResultSchema = z.discriminatedUnion("ok", [
  success.extend({ data: preferences.extend({ updatedAt: z.iso.datetime() }) }),
  failure,
]);
export const SaveProfileNameResultSchema = z.discriminatedUnion("ok", [
  success.extend({ data: z.strictObject({ updatedAt: z.iso.datetime() }) }),
  failure,
]);
export type SavePreferencesCommand = z.infer<
  typeof SavePreferencesCommandSchema
>;
export type SaveProfileNameCommand = z.infer<
  typeof SaveProfileNameCommandSchema
>;
export type SavePreferencesResult = z.infer<typeof SavePreferencesResultSchema>;
export type SaveProfileNameResult = z.infer<typeof SaveProfileNameResultSchema>;
