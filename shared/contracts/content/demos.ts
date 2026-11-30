import { z } from "zod";
import { UuidSchema } from "../common.js";
/** Content selects a shipped teaching preset, never executable source. */
export const DemoSchema = z.discriminatedUnion("id", [
  z.strictObject({
    id: z.literal("window-comparison"),
    sectionId: UuidSchema,
    preset: z.enum(["boundary", "retained-log"]),
  }),
  z.strictObject({
    id: z.literal("token-bucket"),
    sectionId: UuidSchema,
    preset: z.enum(["unit", "weighted"]),
  }),
  z.strictObject({
    id: z.literal("concurrency-race"),
    sectionId: UuidSchema,
    preset: z.enum(["unsafe", "atomic"]),
  }),
]);
export type Demo = z.infer<typeof DemoSchema>;
