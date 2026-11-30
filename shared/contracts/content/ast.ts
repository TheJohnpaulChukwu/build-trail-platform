/** Inert course rendering data; internal link tokens are resolved within an edition. */
export type Inline =
  | { type: "text" | "inlineCode"; value: string }
  | { type: "emphasis" | "strong"; children: Inline[] }
  | { type: "link"; destination: string; children: Inline[] }
  | { type: "break" };
export type Block =
  | { type: "heading"; level: 2 | 3 | 4 | 5 | 6; text: string; anchor: string }
  | { type: "paragraph"; inlines: Inline[] }
  | { type: "code"; language: string; text: string }
  | { type: "blockquote"; blocks: Block[] }
  | { type: "thematicBreak" }
  | { type: "image"; assetId: string; alt: string; title?: string | undefined }
  | {
      type: "list";
      ordered: boolean;
      start?: number | undefined;
      items: { blocks: Block[]; checked?: boolean | undefined }[];
    }
  | { type: "table"; headers: Inline[][]; rows: Inline[][][] };
export interface SectionMapping {
  id: string;
  anchor: string;
  start: number;
  end: number;
}

// The importer and read boundary share the same inert node contract.
import { z } from "zod";
import { UuidSchema } from "../common.js";
const anchor = z
  .string()
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const text = z
  .string()
  .max(1_048_576)
  .refine((value) => !value.includes("\0"));
const destination = z
  .string()
  .max(4096)
  .refine((value) => {
    if (
      /^(?:lesson|reference):[0-9a-f-]{36}(?:#[a-z0-9]+(?:-[a-z0-9]+)*)?$/.test(
        value,
      ) ||
      /^asset:[0-9a-f-]{36}$/.test(value)
    )
      return true;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  });
const InlineSchema: z.ZodType<Inline> = z.lazy(() =>
  z.union([
    z.strictObject({ type: z.enum(["text", "inlineCode"]), value: text }),
    z.strictObject({
      type: z.enum(["emphasis", "strong"]),
      children: z.array(InlineSchema),
    }),
    z.strictObject({
      type: z.literal("link"),
      destination,
      children: z.array(InlineSchema),
    }),
    z.strictObject({ type: z.literal("break") }),
  ]),
);
const BlockSchema: z.ZodType<Block> = z.lazy(() =>
  z.union([
    z.strictObject({
      type: z.literal("heading"),
      level: z.union([
        z.literal(2),
        z.literal(3),
        z.literal(4),
        z.literal(5),
        z.literal(6),
      ]),
      text,
      anchor,
    }),
    z.strictObject({
      type: z.literal("paragraph"),
      inlines: z.array(InlineSchema),
    }),
    z.strictObject({
      type: z.literal("code"),
      language: z.string().max(100),
      text: z.string().max(100_000),
    }),
    z.strictObject({
      type: z.literal("blockquote"),
      blocks: z.array(BlockSchema),
    }),
    z.strictObject({ type: z.literal("thematicBreak") }),
    z.strictObject({
      type: z.literal("image"),
      assetId: UuidSchema,
      alt: text,
      title: text.optional(),
    }),
    z.strictObject({
      type: z.literal("list"),
      ordered: z.boolean(),
      start: z.number().int().nonnegative().optional(),
      items: z.array(
        z.strictObject({
          blocks: z.array(BlockSchema),
          checked: z.boolean().optional(),
        }),
      ),
    }),
    z.strictObject({
      type: z.literal("table"),
      headers: z.array(z.array(InlineSchema)),
      rows: z.array(z.array(z.array(InlineSchema))),
    }),
  ]),
);
/** Bound nesting before recursive schema traversal, including corrupted stored values. */
const boundedAst = z.unknown().superRefine((value, ctx) => {
  const pending = [{ value, depth: 0 }];
  let nodes = 0;
  while (pending.length) {
    const item = pending.pop()!;
    if (++nodes > 50_000 || item.depth > 32) {
      ctx.addIssue({
        code: "custom",
        message: "AST exceeds structural bounds",
      });
      return;
    }
    if (item.value && typeof item.value === "object")
      for (const child of Object.values(item.value))
        pending.push({ value: child, depth: item.depth + 1 });
  }
  if (new TextEncoder().encode(JSON.stringify(value) ?? "").length > 4_194_304)
    ctx.addIssue({ code: "custom", message: "AST exceeds byte limit" });
});
export const AstSchema = boundedAst.pipe(
  z.strictObject({ schemaVersion: z.literal(1), blocks: z.array(BlockSchema) }),
);
export const SectionMappingSchema = z.strictObject({
  id: UuidSchema,
  anchor,
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
});
