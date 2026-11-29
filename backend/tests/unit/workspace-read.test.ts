import { expect, it } from "vitest";
import { WorkspaceDescriptorSchema } from "../../../shared/contracts/workspace-read.js";
const id = "11111111-1111-4111-8111-111111111111";
const value = {
  courseId: id,
  versionId: id,
  workspaceEpoch: "0",
  workspaceRevision: "0",
  navigationRevision: "0",
  lastLessonId: null,
  lastSectionId: null,
  expandedMilestoneIds: [],
  lastActivityAt: null,
};
it("accepts virtual state and exact maximum bigint strings", () => {
  expect(WorkspaceDescriptorSchema.parse(value)).toEqual(value);
  expect(
    WorkspaceDescriptorSchema.safeParse({
      ...value,
      workspaceRevision: "9223372036854775807",
    }).success,
  ).toBe(true);
});
it("rejects lossy revisions, invalid identifiers, duplicate milestones and unknown properties", () => {
  for (const patch of [
    { workspaceRevision: 9007199254740992 },
    { workspaceEpoch: "9223372036854775808" },
    { navigationRevision: "01" },
    { courseId: "bad" },
    { expandedMilestoneIds: [id, id] },
    { expandedMilestoneIds: Array(51).fill(id) },
    { userId: id },
    { lastActivityAt: "2026-01-01T00:00:00+01:00" },
  ])
    expect(
      WorkspaceDescriptorSchema.safeParse({ ...value, ...patch }).success,
    ).toBe(false);
});
it("rejects a section without a lesson", () => {
  expect(
    WorkspaceDescriptorSchema.safeParse({ ...value, lastSectionId: id })
      .success,
  ).toBe(false);
  expect(
    WorkspaceDescriptorSchema.safeParse({
      ...value,
      lastSectionId: id,
      lastLessonId: id,
      lastActivityAt: "2026-01-01T00:00:00Z",
    }).success,
  ).toBe(true);
});
