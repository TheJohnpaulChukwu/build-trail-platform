import { ZodError } from "zod";
import {
  TextBodySchema,
  type SaveNoteCommand,
} from "../../../../shared/contracts/lesson-notes.js";
import type { NoteSnapshot } from "../../../../shared/contracts/progress-read.js";
import { ProgressError } from "../../infrastructure/http/progress.js";
import type {
  DraftScope,
  DraftStore,
  NoteDraft,
} from "../../infrastructure/drafts/notes.js";
export type NoteState = {
  phase:
    | "loading"
    | "ready"
    | "dirty"
    | "saving"
    | "error"
    | "conflict"
    | "unavailable";
  text: string;
  serverText: string;
  message: string;
  localFailure: boolean;
  retryAt: number;
};
export type TextCommand = SaveNoteCommand & { itemId?: string };
type Ack = { revision: string; workspaceEpoch: string };
export type NotePort = {
  read(signal: AbortSignal): Promise<NoteSnapshot>;
  write(command: TextCommand, signal: AbortSignal): Promise<Ack>;
};
/** Owns one record across editor mounts. Frozen retries, local generations and server revisions have separate lifetimes. */
export class NoteCoordinator {
  private state: NoteState = {
    phase: "loading",
    text: "",
    serverText: "",
    message: "",
    localFailure: false,
    retryAt: 0,
  };
  private listeners = new Set<() => void>();
  private controller = new AbortController();
  private base = { epoch: "0", revision: "0" };
  private generation = 0;
  private pending: TextCommand | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private firstEdit = 0;
  private attempts = 0;
  private writing = false;
  private resolving = false;
  private storageQueue: Promise<void> = Promise.resolve();
  private loaded = false;
  private invalidDraft = false;
  constructor(
    readonly scope: DraftScope,
    private versionId: string,
    private port: NotePort,
    private store: DraftStore,
  ) {}
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private emit(patch: Partial<NoteState>) {
    if (this.controller.signal.aborted) return;
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }
  get hasPending() {
    return (
      this.pending !== null ||
      ["dirty", "saving", "error", "conflict"].includes(this.state.phase)
    );
  }
  private record(): NoteDraft {
    return {
      schemaVersion: 1,
      scope: this.scope,
      epoch: this.base.epoch,
      revision: this.base.revision,
      generation: this.generation,
      text: this.state.text,
      pending: this.pending,
      updatedAt: Date.now(),
    };
  }
  private persist(remove = false) {
    const record = this.record();
    this.storageQueue = this.storageQueue.then(async () => {
      try {
        if (remove) await this.store.remove(this.scope);
        else await this.store.put(record);
        this.emit({ localFailure: false });
      } catch {
        this.emit({ localFailure: true });
      }
    });
    return this.storageQueue;
  }
  async load() {
    if (this.loaded) return;
    this.loaded = true;
    let draft: NoteDraft | null = null;
    try {
      draft = await this.store.read(this.scope);
    } catch (error) {
      this.invalidDraft =
        error instanceof ZodError ||
        (error instanceof Error && error.message === "Draft scope mismatch");
      this.emit({ localFailure: true });
    }
    try {
      const snapshot = await this.port.read(this.controller.signal);
      if (this.controller.signal.aborted) return;
      if (snapshot.workspace.versionId !== this.versionId) {
        this.emit({
          phase: "unavailable",
          message: "Open your saved course edition to edit saved work.",
        });
        return;
      }
      this.base = {
        epoch: snapshot.workspace.workspaceEpoch,
        revision: snapshot.note?.revision ?? "0",
      };
      const serverText = snapshot.note?.body ?? "";
      if (this.invalidDraft) {
        this.emit({
          phase: "unavailable",
          serverText,
          message:
            "A local draft could not be read. It has not been overwritten. Download your drafts or restore browser storage before editing.",
        });
        return;
      }
      if (draft) {
        this.generation = draft.generation;
        this.pending = draft.pending;
        const conflict =
          draft.epoch !== this.base.epoch ||
          (draft.revision !== this.base.revision && !draft.pending);
        this.emit({
          phase: conflict ? "conflict" : "dirty",
          text: draft.text,
          serverText,
          message: conflict
            ? "Your saved work changed. Compare both copies before saving."
            : "Recovered a local draft; it is not yet confirmed saved.",
        });
        if (!conflict) void this.flush();
      } else
        this.emit({
          phase: "ready",
          text: serverText,
          serverText,
          message: "",
        });
    } catch {
      this.emit({
        phase: "unavailable",
        text: draft?.text ?? "",
        message:
          "Saved work could not be loaded. Editing is disabled until a successful read.",
      });
    }
  }
  edit(text: string) {
    if (
      ["loading", "unavailable"].includes(this.state.phase) ||
      this.controller.signal.aborted
    )
      return;
    this.generation++;
    const conflicting = this.state.phase === "conflict";
    this.emit({
      text,
      phase: conflicting ? "conflict" : "dirty",
      message: TextBodySchema.safeParse(text).success
        ? ""
        : "Answers must be valid text up to 50,000 characters and 200,000 bytes.",
    });
    void this.persist();
    if (conflicting || this.state.message || (this.pending && !this.writing))
      return;
    this.firstEdit ||= Date.now();
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () => void this.flush(),
      Math.min(800, Math.max(0, 5000 - (Date.now() - this.firstEdit))),
    );
  }
  async flush() {
    if (
      this.controller.signal.aborted ||
      this.writing ||
      ["loading", "unavailable", "conflict"].includes(this.state.phase) ||
      Date.now() < this.state.retryAt
    )
      return;
    if (!this.pending && !TextBodySchema.safeParse(this.state.text).success)
      return;
    if (!this.pending && this.state.text === this.state.serverText) {
      this.emit({ phase: "ready", message: "" });
      await this.persist(true);
      return;
    }
    clearTimeout(this.timer);
    this.firstEdit = 0;
    this.writing = true;
    this.pending ??= {
      schemaVersion: 1,
      mutationId: crypto.randomUUID(),
      courseId: this.scope.courseId,
      lessonId: this.scope.lessonId,
      ...(this.scope.itemId ? { itemId: this.scope.itemId } : {}),
      expectedWorkspaceEpoch: this.base.epoch,
      expectedRevision: this.base.revision,
      body: this.state.text,
    };
    const command = this.pending;
    this.emit({ phase: "saving", message: "", retryAt: 0 });
    await this.persist();
    try {
      this.controller.signal.throwIfAborted();
      const ack = await this.port.write(command, this.controller.signal);
      const latest = await this.port.read(this.controller.signal);
      if (this.controller.signal.aborted) return;
      const revision = latest.note?.revision ?? "0";
      this.base = { epoch: latest.workspace.workspaceEpoch, revision };
      this.pending = null;
      this.attempts = 0;
      if (
        ack.workspaceEpoch !== this.base.epoch ||
        ack.revision !== revision ||
        latest.workspace.versionId !== this.versionId
      ) {
        this.emit({
          phase: "conflict",
          serverText: latest.note?.body ?? "",
          message: "The saved copy changed while saving. Compare both copies.",
        });
        await this.persist();
        return;
      }
      const newer = this.state.text !== command.body;
      this.emit({
        phase: newer ? "dirty" : "ready",
        serverText: command.body,
        message: "",
      });
      await this.persist(!newer);
    } catch (cause) {
      if (this.controller.signal.aborted) return;
      const error =
        cause instanceof ProgressError
          ? cause
          : new ProgressError("RETRYABLE_FAILURE");
      if (["CONFLICT", "WORKSPACE_CHANGED"].includes(error.code)) {
        try {
          const latest = await this.port.read(this.controller.signal);
          this.base = {
            epoch: latest.workspace.workspaceEpoch,
            revision: latest.note?.revision ?? "0",
          };
          this.emit({
            phase: "conflict",
            serverText: latest.note?.body ?? "",
            message:
              "This answer changed elsewhere. Compare both copies before saving.",
          });
        } catch {
          this.emit({
            phase: "error",
            message:
              "Could not read the conflicting saved copy. Retry to compare safely.",
          });
        }
      } else {
        if (error.code === "QUOTA_EXCEEDED") this.pending = null;
        const transient = ["RETRYABLE_FAILURE", "RATE_LIMITED"].includes(
          error.code,
        );
        const delay = Math.max(
          error.retryAfterSeconds * 1000,
          Math.min(30000, 1000 * 2 ** this.attempts),
        );
        this.emit({
          phase: "error",
          retryAt: transient ? Date.now() + delay : 0,
          message:
            error.code === "QUOTA_EXCEEDED"
              ? "Your study storage limit is reached. Your text is retained; shorten it or download a copy."
              : error.code === "UNAUTHENTICATED"
                ? "Sign in to the same account to recover this draft."
                : "Save not confirmed. Your draft is retained.",
        });
        if (transient && this.attempts++ < 6)
          this.timer = setTimeout(
            () => void this.flush(),
            delay + Math.floor(Math.random() * 200),
          );
      }
      await this.persist();
    } finally {
      this.writing = false;
      if (!this.controller.signal.aborted && this.state.phase === "dirty")
        this.timer = setTimeout(() => void this.flush(), 0);
    }
  }
  async resolve(keepLocal: boolean) {
    if (this.state.phase !== "conflict" || this.resolving) return;
    this.resolving = true;
    try {
      const latest = await this.port.read(this.controller.signal);
      if (this.controller.signal.aborted) return;
      if (latest.workspace.versionId !== this.versionId) {
        this.emit({
          phase: "unavailable",
          message: "Open your saved edition before resolving this draft.",
        });
        return;
      }
      // A fresh read may itself reveal another edit: require another explicit comparison.
      if (
        latest.workspace.workspaceEpoch !== this.base.epoch ||
        (latest.note?.revision ?? "0") !== this.base.revision
      ) {
        this.base = {
          epoch: latest.workspace.workspaceEpoch,
          revision: latest.note?.revision ?? "0",
        };
        this.emit({
          serverText: latest.note?.body ?? "",
          message: "The saved copy changed again. Review it before choosing.",
        });
        return;
      }
      this.pending = null;
      clearTimeout(this.timer);
      this.attempts = 0;
      this.emit({
        text: keepLocal ? this.state.text : (latest.note?.body ?? ""),
        serverText: latest.note?.body ?? "",
        phase: keepLocal ? "dirty" : "ready",
        message: "",
        retryAt: 0,
      });
      await this.persist(!keepLocal);
      if (keepLocal) void this.flush();
    } catch {
      this.emit({
        message: "Could not refresh the saved copy. Both copies are retained.",
      });
    } finally {
      this.resolving = false;
    }
  }
  async refresh() {
    if (!this.loaded || this.writing || this.controller.signal.aborted) return;
    if (this.state.phase === "unavailable") {
      this.loaded = false;
      this.invalidDraft = false;
      await this.load();
      return;
    }
    try {
      const latest = await this.port.read(this.controller.signal);
      if (this.controller.signal.aborted) return;
      const changed =
        latest.workspace.workspaceEpoch !== this.base.epoch ||
        (latest.note?.revision ?? "0") !== this.base.revision;
      if (!changed) return;
      this.base = {
        epoch: latest.workspace.workspaceEpoch,
        revision: latest.note?.revision ?? "0",
      };
      const serverText = latest.note?.body ?? "";
      if (this.hasPending) {
        clearTimeout(this.timer);
        this.emit({
          phase: "conflict",
          serverText,
          message: "A newer saved copy is available. Your draft is preserved.",
        });
        void this.persist();
      } else this.emit({ phase: "ready", text: serverText, serverText });
    } catch {
      if (!this.hasPending)
        this.emit({
          phase: "unavailable",
          message: "Could not refresh saved work. Retry before editing.",
        });
    }
  }
  dispose() {
    if (this.hasPending) void this.persist();
    clearTimeout(this.timer);
    this.controller.abort();
    this.listeners.clear();
    return this.storageQueue;
  }
}
