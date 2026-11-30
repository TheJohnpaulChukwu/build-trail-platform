import { SaveReflectionCommandSchema } from "../../../../shared/contracts/lesson-reflections.js";
import { z } from "zod";
import {
  SaveNoteCommandSchema,
  TextBodySchema,
} from "../../../../shared/contracts/lesson-notes.js";
import {
  RevisionSchema,
  UuidSchema,
} from "../../../../shared/contracts/common.js";
export const DraftScopeSchema = z
  .strictObject({
    environment: z.string().min(1),
    accountId: UuidSchema,
    courseId: UuidSchema,
    lessonId: UuidSchema,
    kind: z.enum(["note", "reflection", "evidence"]),
    itemId: UuidSchema.optional(),
  })
  .refine(
    (s) => (s.kind === "reflection" ? !!s.itemId : s.itemId === undefined),
    "Invalid study field scope",
  );
export type DraftScope = z.infer<typeof DraftScopeSchema>;
export const NoteDraftSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    scope: DraftScopeSchema,
    epoch: RevisionSchema,
    revision: RevisionSchema,
    generation: z.number().int().nonnegative().safe(),
    text: TextBodySchema,
    pending: z
      .union([SaveNoteCommandSchema, SaveReflectionCommandSchema])
      .nullable(),
    updatedAt: z.number().finite(),
  })
  .refine(
    (d) =>
      !d.pending ||
      (d.pending.courseId === d.scope.courseId &&
        d.pending.lessonId === d.scope.lessonId &&
        ("itemId" in d.pending
          ? d.pending.itemId === d.scope.itemId
          : d.scope.itemId === undefined)),
    "Draft command scope mismatch",
  );
export type NoteDraft = z.infer<typeof NoteDraftSchema>;
export interface DraftStore {
  read(scope: DraftScope): Promise<NoteDraft | null>;
  put(draft: NoteDraft): Promise<void>;
  remove(scope: DraftScope): Promise<void>;
  list(accountId: string): Promise<NoteDraft[]>;
}
export function draftKey(scope: DraftScope) {
  return JSON.stringify([
    scope.environment,
    scope.accountId,
    scope.courseId,
    scope.lessonId,
    scope.kind,
    ...(scope.itemId ? [scope.itemId] : []),
  ]);
}
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("buildtrail-study-drafts", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("notes");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("Draft storage unavailable"));
    request.onblocked = () =>
      reject(new Error("Draft storage upgrade blocked"));
  });
}
async function transaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("notes", mode);
    const request = action(tx.objectStore("notes"));
    tx.oncomplete = () => {
      db.close();
      resolve(request.result);
    };
    tx.onerror = tx.onabort = () => {
      db.close();
      reject(new Error("Draft storage unavailable"));
    };
  });
}
/** Private drafts are account/environment scoped, not encrypted, and never contain credentials. Invalid records remain quarantined in storage. */
export const noteDrafts: DraftStore = {
  async read(scope) {
    const raw = await transaction("readonly", (s) => s.get(draftKey(scope)));
    if (raw === undefined) return null;
    const draft = NoteDraftSchema.parse(raw);
    if (draftKey(draft.scope) !== draftKey(scope))
      throw Error("Draft scope mismatch");
    return draft;
  },
  async put(draft) {
    NoteDraftSchema.parse(draft);
    await transaction("readwrite", (s) => s.put(draft, draftKey(draft.scope)));
  },
  async remove(scope) {
    await transaction("readwrite", (s) => s.delete(draftKey(scope)));
  },
  async list(accountId) {
    const raw = await rawAccountDrafts(accountId);
    return raw
      .map(({ value }) => NoteDraftSchema.parse(value))
      .filter(
        (d) =>
          d.scope.accountId === accountId &&
          d.scope.environment === location.origin,
      );
  },
};

/** Export/explicit discard can recover quarantined values without treating them as executable commands. */
export async function rawAccountDrafts(accountId: string) {
  const keys = await transaction("readonly", (store) => store.getAllKeys());
  const scoped = keys.filter((key) => {
    if (typeof key !== "string") return false;
    try {
      const parts: unknown = JSON.parse(key);
      return (
        Array.isArray(parts) &&
        parts[0] === location.origin &&
        parts[1] === accountId
      );
    } catch {
      return false;
    }
  });
  return Promise.all(
    scoped.map(async (key) => ({
      key,
      value: (await transaction("readonly", (store) =>
        store.get(key),
      )) as unknown,
    })),
  );
}
export async function clearAccountDrafts(accountId: string) {
  for (const { key } of await rawAccountDrafts(accountId))
    await transaction("readwrite", (store) => store.delete(key));
}
