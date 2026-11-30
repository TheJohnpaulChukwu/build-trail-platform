import type {
  ProgressReadQuery,
  ProgressSnapshot,
  ChecklistSnapshot,
  NoteSnapshot,
  ReflectionSnapshot,
  EvidenceSnapshot,
  ReflectionReadQuery,
} from "../../shared/contracts/progress-read.js";
export interface ProgressReadAccess {
  reflection(
    bearer: string,
    query: ReflectionReadQuery,
    signal: AbortSignal,
  ): Promise<
    | { kind: "success"; data: ReflectionSnapshot }
    | { kind: "unauthenticated" | "forbidden" | "not-found" | "unavailable" }
  >;
  evidence(
    bearer: string,
    query: ProgressReadQuery,
    signal: AbortSignal,
  ): Promise<
    | { kind: "success"; data: EvidenceSnapshot }
    | { kind: "unauthenticated" | "forbidden" | "not-found" | "unavailable" }
  >;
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
