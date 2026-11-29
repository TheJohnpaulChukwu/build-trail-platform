import { expect, it } from "vitest";
import {
  SaveReflectionCommandSchema,
  SaveReflectionResultSchema,
} from "../../../shared/contracts/lesson-reflections.js";
import { TextBodySchema } from "../../../shared/contracts/lesson-notes.js";
const command = {
  schemaVersion: 1,
  mutationId: "11111111-1111-4111-8111-111111111111",
  courseId: "22222222-2222-4222-8222-222222222222",
  lessonId: "33333333-3333-4333-8333-333333333333",
  itemId: "44444444-4444-4444-8444-444444444444",
  expectedWorkspaceEpoch: "0",
  expectedRevision: "0",
  body: "",
};
it.each(["", "  exact\r\ntext\t", "😀".repeat(50000), "\u0001".repeat(50000)])(
  "preserves valid text exactly",
  (body) => {
    expect(TextBodySchema.parse(body)).toBe(body);
  },
);
it.each([
  "a".repeat(50001),
  "😀".repeat(50001),
  "\u0000",
  "\ud800",
  "\udfff",
  null,
  42,
])("rejects invalid text", (body) => {
  expect(TextBodySchema.safeParse(body).success).toBe(false);
});
it("accepts only the exact record command", () => {
  expect(SaveReflectionCommandSchema.parse(command)).toEqual(command);
  for (const extra of [
    { versionId: command.courseId },
    { userId: command.courseId },
    { expectedRevision: 0 },
    { expectedRevision: "01" },
    { expectedRevision: "9223372036854775808" },
    { body: null },
    { itemId: null },
    { itemId: "not-a-uuid" },
  ])
    expect(
      SaveReflectionCommandSchema.safeParse({ ...command, ...extra }).success,
    ).toBe(false);
});
it("acknowledges metadata without accepting a note body in the result", () => {
  const result = {
    ok: true,
    mutationId: command.mutationId,
    requestId: command.mutationId,
    replayed: false,
    workspaceChanged: false,
    data: {
      courseId: command.courseId,
      lessonId: command.lessonId,
      itemId: command.itemId,
      workspaceEpoch: "0",
      workspaceRevision: "1",
      revision: "1",
      updatedAt: "2026-11-28T00:00:00.000Z",
    },
  };
  expect(SaveReflectionResultSchema.parse(result)).toEqual(result);
  expect(
    SaveReflectionResultSchema.safeParse({
      ...result,
      data: { ...result.data, body: "private" },
    }).success,
  ).toBe(false);
});
