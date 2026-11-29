import { expect, it } from "vitest";
import {
  SetChecklistCommandSchema,
  SetChecklistResultSchema,
} from "../../../shared/contracts/checklist-answers.js";
const command = {
  schemaVersion: 1,
  mutationId: "11111111-1111-4111-8111-111111111111",
  courseId: "22222222-2222-4222-8222-222222222222",
  lessonId: "33333333-3333-4333-8333-333333333333",
  itemId: "44444444-4444-4444-8444-444444444444",
  expectedWorkspaceEpoch: "0",
  expectedRevision: "0",
  checked: false,
};
it("accepts explicit booleans and rejects stale replacement/envelope fields", () => {
  for (const checked of [true, false])
    expect(
      SetChecklistCommandSchema.parse({ ...command, checked }).checked,
    ).toBe(checked);
  for (const extra of [
    { checked: null },
    { checked: 0 },
    { checked: "false" },
    { body: "text" },
    { needsReview: true },
    { itemId: "bad" },
    { items: [] },
    { userId: command.courseId },
    { versionId: command.courseId },
    { expectedRevision: 0 },
    { expectedRevision: "01" },
    { expectedRevision: "9223372036854775808" },
  ])
    expect(
      SetChecklistCommandSchema.safeParse({ ...command, ...extra }).success,
    ).toBe(false);
  const { checked, ...missing } = command;
  void checked;
  expect(SetChecklistCommandSchema.safeParse(missing).success).toBe(false);
});
it("acknowledges the individual item and checked value with exact revision metadata", () => {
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
      checked: false,
      workspaceEpoch: "0",
      workspaceRevision: "1",
      revision: "1",
      updatedAt: "2026-11-28T00:00:00.000Z",
    },
  };
  expect(SetChecklistResultSchema.parse(result)).toEqual(result);
  for (const extra of [
    { checked: "false" },
    { body: "private" },
    { items: [] },
  ])
    expect(
      SetChecklistResultSchema.safeParse({
        ...result,
        data: { ...result.data, ...extra },
      }).success,
    ).toBe(false);
});
