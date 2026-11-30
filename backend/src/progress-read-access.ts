import type {
  ProgressReadQuery,
  ProgressSnapshot,
  ChecklistSnapshot,
  NoteSnapshot,
} from "../../shared/contracts/progress-read.js";
export interface ProgressReadAccess {
  notes(
    bearer: string,
    query: ProgressReadQuery,
    signal: AbortSignal,
  ): Promise<
    | { kind: "success"; data: NoteSnapshot }
    | { kind: "unauthenticated" | "forbidden" | "not-found" | "unavailable" }
  >;
  checklists(
    bearer: string,
    query: ProgressReadQuery,
    signal: AbortSignal,
  ): Promise<
    | { kind: "success"; data: ChecklistSnapshot }
    | { kind: "unauthenticated" | "forbidden" | "not-found" | "unavailable" }
  >;
  read(
    bearer: string,
    query: ProgressReadQuery,
    signal: AbortSignal,
  ): Promise<
    | { kind: "success"; data: ProgressSnapshot }
    | { kind: "unauthenticated" | "forbidden" | "not-found" | "unavailable" }
  >;
}
