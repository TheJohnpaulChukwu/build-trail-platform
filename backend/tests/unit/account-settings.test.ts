import { expect, it } from "vitest";
import {
  SavePreferencesCommandSchema,
  SaveProfileNameCommandSchema,
  SavePreferencesResultSchema,
  SaveProfileNameResultSchema,
} from "../../../shared/contracts/account-settings.js";
import { AccountContextSchema } from "../../../shared/contracts/identity.js";
const id = "11111111-1111-4111-8111-111111111111";
const base = { schemaVersion: 1, mutationId: id };
it("accepts nonempty allowlisted preference patches and strict revisions", () => {
  for (const patch of [
    { theme: "dark" },
    { readingSize: "extra_large" },
    { readingFont: "proportional" },
    { focus: false },
    {
      theme: "system",
      readingSize: "normal",
      readingFont: "mono",
      focus: true,
    },
  ])
    expect(
      SavePreferencesCommandSchema.safeParse({
        ...base,
        expectedRevision: "0",
        patch,
      }).success,
    ).toBe(true);
  for (const patch of [
    {},
    null,
    [],
    { theme: "blue" },
    { focus: "false" },
    { focus: null },
    { displayName: "test" },
    { theme: "dark", userId: id },
  ])
    expect(
      SavePreferencesCommandSchema.safeParse({
        ...base,
        expectedRevision: "0",
        patch,
      }).success,
    ).toBe(false);
  for (const extra of [
    { expectedRevision: 0 },
    { expectedRevision: "01" },
    { expectedRevision: "9223372036854775808" },
    { courseId: id },
    { expectedWorkspaceEpoch: "0" },
  ])
    expect(
      SavePreferencesCommandSchema.safeParse({
        ...base,
        expectedRevision: "0",
        patch: { focus: true },
        ...extra,
      }).success,
    ).toBe(false);
});
it("accepts exact nullable Unicode names and rejects authority fields", () => {
  for (const displayName of [
    null,
    "",
    "  Synthetic learner  ",
    "😀".repeat(100),
  ])
    expect(
      SaveProfileNameCommandSchema.parse({ ...base, displayName }).displayName,
    ).toBe(displayName);
  for (const extra of [
    {},
    { displayName: 5 },
    { displayName: "😀".repeat(101) },
    { displayName: "a\u0000" },
    { displayName: "\uD800" },
    { displayName: null, accountState: "active" },
    { displayName: null, isOwner: true },
    { displayName: null, expectedRevision: "0" },
  ])
    expect(
      SaveProfileNameCommandSchema.safeParse({ ...base, ...extra }).success,
    ).toBe(false);
});
it("accepts the same 100-code-point display name in account reads", () => {
  expect(AccountContextSchema.shape.displayName.parse("😀".repeat(100))).toBe(
    "😀".repeat(100),
  );
});
it("returns full preference values and name acknowledgements without personal text", () => {
  const envelope = { ok: true, mutationId: id, requestId: id, replayed: false };
  const preferences = {
    theme: "dark",
    readingSize: "normal",
    readingFont: "mono",
    focus: false,
    revision: "1",
    updatedAt: "2026-11-29T00:00:00.000Z",
  };
  expect(
    SavePreferencesResultSchema.parse({ ...envelope, data: preferences }),
  ).toEqual({ ...envelope, data: preferences });
  expect(
    SaveProfileNameResultSchema.parse({
      ...envelope,
      data: { updatedAt: preferences.updatedAt },
    }).ok,
  ).toBe(true);
  expect(
    SaveProfileNameResultSchema.safeParse({
      ...envelope,
      data: { updatedAt: preferences.updatedAt, displayName: "Private" },
    }).success,
  ).toBe(false);
});
