import {
  noteDrafts,
  rawAccountDrafts,
  clearAccountDrafts,
  draftKey,
  type DraftScope,
} from "../../infrastructure/drafts/notes.js";
import { readNote, writeNote } from "../../infrastructure/http/notes.js";
import type { SessionRequest } from "../auth/port.js";
import { NoteCoordinator } from "./note-coordinator.js";
const records = new Map<
  string,
  { coordinator: NoteCoordinator; users: number; versionId: string }
>();
export function acquireNote(
  scope: DraftScope,
  versionId: string,
  request: SessionRequest,
) {
  const key = draftKey(scope);
  let record = records.get(key);
  if (record && record.versionId !== versionId) {
    void record.coordinator.dispose();
    records.delete(key);
    record = undefined;
  }
  if (!record) {
    record = {
      users: 0,
      versionId,
      coordinator: new NoteCoordinator(
        scope,
        versionId,
        {
          read: (signal) =>
            readNote(
              request,
              scope.accountId,
              { courseId: scope.courseId, lessonId: scope.lessonId },
              signal,
            ),
          write: (command, signal) =>
            writeNote(request, scope.accountId, command, signal),
        },
        noteDrafts,
      ),
    };
    records.set(key, record);
    const owned = record;
    owned.coordinator.subscribe(() => {
      if (
        owned.users === 0 &&
        owned.coordinator.getSnapshot().phase === "ready" &&
        records.get(key) === owned
      ) {
        void owned.coordinator.dispose();
        records.delete(key);
      }
    });
  }
  record.users++;
  void record.coordinator.load();
  const current = record;
  return {
    coordinator: current.coordinator,
    release() {
      current.users--;
      queueMicrotask(() => {
        if (
          current.users === 0 &&
          !current.coordinator.hasPending &&
          records.get(key) === current
        ) {
          void current.coordinator.dispose();
          records.delete(key);
        }
      });
    },
  };
}
/** Expiry/account changes preserve same-user drafts but stop all old requests and timers. */
export function stopNotes() {
  const pending = [...records.values()].map(({ coordinator }) =>
    coordinator.dispose(),
  );
  records.clear();
  return Promise.all(pending);
}
export async function pendingNotes(accountId: string) {
  const saved = await noteDrafts.list(accountId);
  return (
    saved.length > 0 ||
    [...records.values()].some(
      (r) =>
        r.coordinator.scope.accountId === accountId && r.coordinator.hasPending,
    )
  );
}
export function downloadText(text: string, filename: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function exportNotes(accountId: string) {
  const saved = await rawAccountDrafts(accountId);
  const live = [...records.values()]
    .filter(
      (r) =>
        r.coordinator.scope.accountId === accountId && r.coordinator.hasPending,
    )
    .map((r) => ({
      scope: r.coordinator.scope,
      text: r.coordinator.getSnapshot().text,
    }));
  downloadText(
    JSON.stringify({ saved, live }, null, 2),
    "buildtrail-unsaved-notes.json",
  );
}
export async function discardNotes(accountId: string) {
  await stopNotes();
  await clearAccountDrafts(accountId);
}
