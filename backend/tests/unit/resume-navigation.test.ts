import { expect, it } from "vitest";
import {
  TouchResumeCommandSchema,
  SaveNavigationCommandSchema,
  NavigationResultSchema,
} from "../../../shared/contracts/resume-navigation.js";
const id = "11111111-1111-4111-8111-111111111111";
const base = {
  schemaVersion: 1,
  mutationId: id,
  courseId: id,
  versionId: id,
  expectedWorkspaceEpoch: "0",
};
it("requires an explicit nullable section and rejects record/client time fields", () => {
  for (const sectionId of [null, id])
    expect(
      TouchResumeCommandSchema.parse({ ...base, lessonId: id, sectionId })
        .sectionId,
    ).toBe(sectionId);
  for (const extra of [
    {},
    { sectionId: undefined },
    { sectionId: 12 },
    { sectionId: null, expectedRevision: "0" },
    { sectionId: null, lastActivityAt: "2026-01-01T00:00:00Z" },
  ])
    expect(
      TouchResumeCommandSchema.safeParse({ ...base, lessonId: id, ...extra })
        .success,
    ).toBe(false);
});
it("bounds distinct navigation IDs and requires exact bigint revision strings", () => {
  const command = {
    ...base,
    expandedMilestoneIds: [id],
    expectedNavigationRevision: "0",
  };
  expect(SaveNavigationCommandSchema.parse(command)).toEqual(command);
  expect(
    SaveNavigationCommandSchema.parse({ ...command, expandedMilestoneIds: [] })
      .expandedMilestoneIds,
  ).toEqual([]);
  const ids = Array.from(
    { length: 50 },
    (_, i) => `11111111-1111-4111-8111-${i.toString().padStart(12, "0")}`,
  );
  expect(
    SaveNavigationCommandSchema.safeParse({
      ...command,
      expandedMilestoneIds: ids,
    }).success,
  ).toBe(true);
  for (const extra of [
    { expandedMilestoneIds: [id, id] },
    { expandedMilestoneIds: [null] },
    { expandedMilestoneIds: [...ids, "22222222-2222-4222-8222-222222222222"] },
    { expectedNavigationRevision: 0 },
    { expectedNavigationRevision: "01" },
    { expectedNavigationRevision: "9223372036854775808" },
    { lessonId: id },
    { checked: true },
    { userId: id },
  ])
    expect(
      SaveNavigationCommandSchema.safeParse({ ...command, ...extra }).success,
    ).toBe(false);
});
it("validates the workspace acknowledgement without progress or private text", () => {
  const result = {
    ok: true,
    mutationId: id,
    requestId: id,
    replayed: false,
    workspaceChanged: false,
    data: {
      courseId: id,
      versionId: id,
      workspaceEpoch: "0",
      workspaceRevision: "1",
      navigationRevision: "0",
      lastLessonId: null,
      lastSectionId: null,
      lastActivityAt: null,
      expandedMilestoneIds: [],
    },
  };
  expect(NavigationResultSchema.parse(result)).toEqual(result);
  for (const extra of [
    { status: "in_progress" },
    { body: "private" },
    { navigationRevision: 1 },
  ])
    expect(
      NavigationResultSchema.safeParse({
        ...result,
        data: { ...result.data, ...extra },
      }).success,
    ).toBe(false);
});
