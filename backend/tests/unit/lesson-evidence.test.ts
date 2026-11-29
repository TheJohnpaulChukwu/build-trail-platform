import { expect, it } from "vitest";
import {
  SaveEvidenceCommandSchema,
  SaveEvidenceResultSchema,
} from "../../../shared/contracts/lesson-evidence.js";
const command = {
  schemaVersion: 1,
  mutationId: "11111111-1111-4111-8111-111111111111",
  courseId: "22222222-2222-4222-8222-222222222222",
  lessonId: "33333333-3333-4333-8333-333333333333",
  expectedWorkspaceEpoch: "0",
  expectedRevision: "0",
  body: "",
};
it("accepts only the exact record command", () => {
  expect(SaveEvidenceCommandSchema.parse(command)).toEqual(command);
  for (const extra of [
    { versionId: command.courseId },
    { userId: command.courseId },
    { expectedRevision: 0 },
    { expectedRevision: "01" },
    { expectedRevision: "9223372036854775808" },
    { body: null },
    { body: "a".repeat(50001) },
    { body: "\u0000" },
    { itemId: command.courseId },
    { attachmentUrl: "https://example.test/file" },
  ])
    expect(
      SaveEvidenceCommandSchema.safeParse({ ...command, ...extra }).success,
    ).toBe(false);
});
it("acknowledges metadata without accepting an evidence body in the result", () => {
  const result = {
    ok: true,
    mutationId: command.mutationId,
    requestId: command.mutationId,
    replayed: false,
    workspaceChanged: false,
    data: {
      courseId: command.courseId,
      lessonId: command.lessonId,
      workspaceEpoch: "0",
      workspaceRevision: "1",
      revision: "1",
      updatedAt: "2026-11-28T00:00:00.000Z",
    },
  };
  expect(SaveEvidenceResultSchema.parse(result)).toEqual(result);
  expect(
    SaveEvidenceResultSchema.safeParse({
      ...result,
      data: { ...result.data, body: "private" },
    }).success,
  ).toBe(false);
});
