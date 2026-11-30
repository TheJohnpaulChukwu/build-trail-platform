import { expect, it, vi } from "vitest";
import {
  DraftScopeSchema,
  NoteDraftSchema,
  draftKey,
} from "../src/infrastructure/drafts/notes.js";
import {
  readStudyText,
  writeStudyText,
} from "../src/infrastructure/http/study-text.js";
const courseId = "11111111-1111-4111-8111-111111111111",
  lessonId = "22222222-2222-4222-8222-222222222222",
  itemId = "33333333-3333-4333-8333-333333333333",
  versionId = "44444444-4444-4444-8444-444444444444";
const scope = {
  environment: "http://localhost",
  accountId: versionId,
  courseId,
  lessonId,
  kind: "note" as const,
};
const workspace = {
  courseId,
  versionId,
  workspaceEpoch: "0",
  workspaceRevision: "1",
  navigationRevision: "0",
  lastLessonId: null,
  lastSectionId: null,
  expandedMilestoneIds: [],
  lastActivityAt: null,
};
const command = {
  schemaVersion: 1 as const,
  mutationId: crypto.randomUUID(),
  courseId,
  lessonId,
  expectedWorkspaceEpoch: "0",
  expectedRevision: "0",
  body: "Exact\r\n text",
};
it("keeps existing note draft keys and isolates each reflection and evidence", () => {
  expect(draftKey(scope)).toBe(
    JSON.stringify([
      scope.environment,
      scope.accountId,
      courseId,
      lessonId,
      "note",
    ]),
  );
  const keys = [
    scope,
    { ...scope, kind: "evidence" as const },
    { ...scope, kind: "reflection" as const, itemId },
    { ...scope, kind: "reflection" as const, itemId: versionId },
  ].map(draftKey);
  expect(new Set(keys).size).toBe(4);
  expect(
    DraftScopeSchema.safeParse({ ...scope, kind: "reflection" }).success,
  ).toBe(false);
  expect(DraftScopeSchema.safeParse({ ...scope, itemId }).success).toBe(false);
});
it("rejects a frozen reflection command belonging to another prompt", () => {
  expect(
    NoteDraftSchema.safeParse({
      schemaVersion: 1,
      scope: { ...scope, kind: "reflection", itemId },
      epoch: "0",
      revision: "0",
      generation: 1,
      text: "draft",
      pending: { ...command, itemId: versionId },
      updatedAt: 0,
    }).success,
  ).toBe(false);
});
it.each(["reflection", "evidence"] as const)(
  "reads and saves independent %s data",
  async (kind) => {
    const target = {
      ...scope,
      kind,
      ...(kind === "reflection" ? { itemId } : {}),
    };
    const record = {
      lessonId,
      body: "saved",
      revision: "1",
      updatedAt: "2026-11-29T12:00:00Z",
      ...(kind === "reflection" ? { itemId } : {}),
    };
    const request = vi.fn(
      async (_id: string, path: string, init?: RequestInit) => {
        if (!init?.method)
          return new Response(
            JSON.stringify({
              workspace,
              [kind === "reflection" ? "answer" : "evidence"]: record,
            }),
          );
        expect(path).toBe(`/rpc/save_${kind}`);
        const input = JSON.parse(String(init.body)).command;
        return new Response(
          JSON.stringify({
            ok: true,
            mutationId: input.mutationId,
            requestId: versionId,
            replayed: false,
            workspaceChanged: false,
            data: {
              ...record,
              courseId,
              workspaceEpoch: "0",
              workspaceRevision: "2",
              body: undefined,
            },
          }),
        );
      },
    );
    const signal = new AbortController().signal;
    expect((await readStudyText(request, target, signal)).note?.body).toBe(
      "saved",
    );
    await writeStudyText(
      request,
      target,
      { ...command, ...(kind === "reflection" ? { itemId } : {}) },
      signal,
    );
    expect(request).toHaveBeenCalledTimes(2);
  },
);
it("refuses to send a mismatched field command", async () => {
  const request = vi.fn();
  await expect(
    writeStudyText(
      request,
      { ...scope, kind: "reflection", itemId },
      command,
      new AbortController().signal,
    ),
  ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(request).not.toHaveBeenCalled();
});
