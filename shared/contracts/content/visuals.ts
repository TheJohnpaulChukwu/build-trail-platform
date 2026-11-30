import { z } from "zod";
import { UuidSchema } from "../common.js";
const text = (max: number) =>
  z
    .string()
    .max(max * 2)
    .refine(
      (v) => v.trim().length > 0 && !v.includes("\0") && [...v].length <= max,
    );
const step = z.strictObject({ label: text(120), detail: text(1000) });
const base = {
  id: UuidSchema,
  sectionId: UuidSchema,
  sourceExample: text(1000),
  caption: text(1000),
  alternative: text(4000),
};
/** Only bounded authored data crosses the importer/API boundary; rendering is shipped code. */
export const VisualSchema = z.discriminatedUnion("rendererId", [
  z.strictObject({
    ...base,
    rendererId: z.literal("state-ledger"),
    data: z
      .strictObject({
        columns: z.array(text(120)).min(1).max(12),
        rows: z.array(z.array(text(1000)).min(1).max(12)).max(200),
      })
      .refine(
        (v) => v.rows.every((r) => r.length === v.columns.length),
        "Ledger row width differs from columns",
      ),
  }),
  z.strictObject({
    ...base,
    rendererId: z.literal("process-flow"),
    data: z.strictObject({ steps: z.array(step).min(1).max(12) }),
  }),
  z.strictObject({
    ...base,
    rendererId: z.literal("comparison"),
    data: z.strictObject({
      lanes: z
        .array(
          z.strictObject({
            label: text(120),
            steps: z.array(step).min(1).max(12),
          }),
        )
        .min(2)
        .max(5),
    }),
  }),
  z.strictObject({
    ...base,
    rendererId: z.literal("state-trace"),
    data: z
      .strictObject({
        unit: text(60),
        maximum: z.number().positive().max(1e9),
        steps: z
          .array(
            z.strictObject({
              label: text(120),
              before: z.number().nonnegative(),
              after: z.number().nonnegative(),
              decision: z.enum(["allow", "reject", "observe"]),
              note: text(1000),
            }),
          )
          .min(1)
          .max(12),
      })
      .refine(
        (v) =>
          v.steps.every((s) => s.before <= v.maximum && s.after <= v.maximum),
        "Trace exceeds scale",
      ),
  }),
]);
export type Visual = z.infer<typeof VisualSchema>;
