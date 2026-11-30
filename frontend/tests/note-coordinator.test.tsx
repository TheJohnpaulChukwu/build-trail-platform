import { afterEach, expect, it, vi } from "vitest";
import {
  NoteCoordinator,
  type NotePort,
} from "../src/features/study/note-coordinator.js";
import type {
  DraftStore,
  NoteDraft,
} from "../src/infrastructure/drafts/notes.js";
import { ProgressError } from "../src/infrastructure/http/progress.js";
const scope = {
  environment: "http://localhost",
  accountId: "11111111-1111-4111-8111-111111111111",
  courseId: "22222222-2222-4222-8222-222222222222",
  lessonId: "33333333-3333-4333-8333-333333333333",
  kind: "note" as const,
};
const versionId = "44444444-4444-4444-8444-444444444444";
const workspace = {
  courseId: scope.courseId,
  versionId,
  workspaceEpoch: "0",
  workspaceRevision: "1",
  navigationRevision: "0",
  lastLessonId: null,
  lastSectionId: null,
  expandedMilestoneIds: [],
  lastActivityAt: null,
};
const active: NoteCoordinator[] = [];
afterEach(() => {
  active.forEach((c) => c.dispose());
  active.length = 0;
  vi.useRealTimers();
});
function fixture() {
  let body = "server",
    revision = "1";
  let draft: NoteDraft | null = null;
  const store: DraftStore = {
    read: vi.fn(async () => draft),
    put: vi.fn(async (d) => {
      draft = structuredClone(d);
    }),
    remove: vi.fn(async () => {
      draft = null;
    }),
    list: vi.fn(async () => (draft ? [draft] : [])),
  };
  const port: NotePort = {
    read: vi.fn(async () => ({
      workspace,
      note: {
        lessonId: scope.lessonId,
        body,
        revision,
        updatedAt: "2026-11-29T12:00:00Z",
      },
    })),
    write: vi.fn(async (command) => {
      body = command.body;
      revision = String(Number(revision) + 1);
      return { revision, workspaceEpoch: "0" };
    }),
  };
  const coordinator = new NoteCoordinator(scope, versionId, port, store);
  active.push(coordinator);
  return {
    coordinator,
    store,
    port,
    setServer: (text: string) => {
      body = text;
      revision = String(Number(revision) + 1);
    },
    getDraft: () => draft,
  };
}
it("preserves newer typing while an earlier request is in flight", async () => {
  const f = fixture();
  await f.coordinator.load();
  const original = f.port.write;
  let release!: () => void;
  f.port.write = vi.fn(async (c, s) => {
    await new Promise<void>((r) => {
      release = r;
    });
    return original(c, s);
  });
  f.coordinator.edit("A");
  const saving = f.coordinator.flush();
  await vi.waitFor(() => expect(f.port.write).toHaveBeenCalledTimes(1));
  f.coordinator.edit("B");
  release();
  await saving;
  expect(f.coordinator.getSnapshot()).toMatchObject({
    text: "B",
    serverText: "A",
    phase: "dirty",
  });
  expect(f.getDraft()?.text).toBe("B");
});
it("replays the same frozen command after response loss", async () => {
  const f = fixture();
  await f.coordinator.load();
  const original = f.port.write;
  let first = true;
  f.port.write = vi.fn(async (c, s) => {
    if (first) {
      first = false;
      throw Error("offline");
    }
    return original(c, s);
  });
  f.coordinator.edit("draft");
  await f.coordinator.flush();
  expect(f.coordinator.getSnapshot().phase).toBe("error");
  await new Promise((r) => setTimeout(r, 1050));
  await f.coordinator.flush();
  const calls = vi.mocked(f.port.write).mock.calls;
  expect(calls.length).toBeGreaterThanOrEqual(2);
  expect(calls[1]?.[0]).toEqual(calls[0]?.[0]);
});
it("does not overwrite a remote edit and resolves only explicitly", async () => {
  const f = fixture();
  await f.coordinator.load();
  f.coordinator.edit("local");
  f.setServer("remote");
  await f.coordinator.refresh();
  expect(f.coordinator.getSnapshot()).toMatchObject({
    phase: "conflict",
    text: "local",
    serverText: "remote",
  });
  expect(f.port.write).not.toHaveBeenCalled();
  await f.coordinator.resolve(false);
  expect(f.coordinator.getSnapshot()).toMatchObject({
    phase: "ready",
    text: "remote",
  });
});
it("does not turn a failed read into an editable empty note", async () => {
  const f = fixture();
  f.port.read = vi.fn(async () => {
    throw Error("offline");
  });
  await f.coordinator.load();
  f.coordinator.edit("unsafe");
  await f.coordinator.flush();
  expect(f.coordinator.getSnapshot().phase).toBe("unavailable");
  expect(f.port.write).not.toHaveBeenCalled();
});
it("retains a recoverable scoped draft when disposed", async () => {
  const f = fixture();
  await f.coordinator.load();
  f.coordinator.edit("recover me");
  f.coordinator.dispose();
  await vi.waitFor(() => expect(f.getDraft()?.text).toBe("recover me"));
  expect(f.getDraft()?.scope).toEqual(scope);
});
it("shows local preservation failure while allowing a cloud save", async () => {
  const f = fixture();
  f.store.put = vi.fn(async () => {
    throw Error("quota");
  });
  await f.coordinator.load();
  f.coordinator.edit("valuable");
  await vi.waitFor(() =>
    expect(f.coordinator.getSnapshot().localFailure).toBe(true),
  );
  await f.coordinator.flush();
  expect(f.coordinator.getSnapshot()).toMatchObject({
    phase: "ready",
    text: "valuable",
  });
});
it("honors quota failures without automatically retrying", async () => {
  vi.useFakeTimers();
  const f = fixture();
  await f.coordinator.load();
  f.port.write = vi.fn(async () => {
    throw new ProgressError("QUOTA_EXCEEDED");
  });
  f.coordinator.edit("valuable");
  await f.coordinator.flush();
  await vi.advanceTimersByTimeAsync(60000);
  expect(f.port.write).toHaveBeenCalledTimes(1);
  expect(f.getDraft()?.text).toBe("valuable");
});
it("debounces typing but saves within five seconds of continuous edits", async () => {
  vi.useFakeTimers();
  const f = fixture();
  await f.coordinator.load();
  for (let i = 0; i < 10; i++) {
    f.coordinator.edit(`draft ${i}`);
    await vi.advanceTimersByTimeAsync(500);
  }
  expect(f.port.write).toHaveBeenCalledTimes(1);
});
it("recovers a same-user draft and compares different server revisions", async () => {
  const f = fixture();
  await f.store.put({
    schemaVersion: 1,
    scope,
    epoch: "0",
    revision: "0",
    generation: 2,
    text: "recovered",
    pending: null,
    updatedAt: 0,
  });
  await f.coordinator.load();
  expect(f.coordinator.getSnapshot()).toMatchObject({
    phase: "conflict",
    text: "recovered",
    serverText: "server",
  });
  expect(f.port.write).not.toHaveBeenCalled();
});
it("ignores an acknowledgement after disposal", async () => {
  const f = fixture();
  await f.coordinator.load();
  let release!: () => void;
  const original = f.port.write;
  f.port.write = vi.fn(async (c, s) => {
    await new Promise<void>((r) => (release = r));
    return original(c, s);
  });
  f.coordinator.edit("private");
  const save = f.coordinator.flush();
  await vi.waitFor(() => expect(f.port.write).toHaveBeenCalled());
  await f.coordinator.dispose();
  const before = f.coordinator.getSnapshot();
  release();
  await save;
  expect(f.coordinator.getSnapshot()).toBe(before);
});
it("allows in-memory editing when IndexedDB is unavailable", async () => {
  const f = fixture();
  f.store.read = vi.fn(async () => {
    throw Error("Storage blocked");
  });
  await f.coordinator.load();
  f.coordinator.edit("memory copy");
  expect(f.coordinator.getSnapshot()).toMatchObject({
    phase: "dirty",
    text: "memory copy",
  });
});
it("includes the stable reflection item in a frozen save", async () => {
  const f = fixture();
  const itemId = "55555555-5555-4555-8555-555555555555";
  const coordinator = new NoteCoordinator(
    { ...scope, kind: "reflection", itemId },
    versionId,
    f.port,
    f.store,
  );
  active.push(coordinator);
  await coordinator.load();
  coordinator.edit("reflection answer");
  await coordinator.flush();
  expect(f.port.write).toHaveBeenCalledWith(
    expect.objectContaining({ itemId, body: "reflection answer" }),
    expect.any(AbortSignal),
  );
});
