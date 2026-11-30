import type { WorkspaceDescriptor } from "../../shared/contracts/workspace-read.js";
import type {
  CourseProgressSnapshot,
  ProgressReadQuery,
  ProgressSnapshot,
  ChecklistSnapshot,
  NoteSnapshot,
  ReflectionSnapshot,
  EvidenceSnapshot,
  ReflectionReadQuery,
} from "../../shared/contracts/progress-read.js";
export interface ProgressReadAccess {
  summary(
    bearer: string,
    courseId: string,
    signal: AbortSignal,
  ): Promise<
    | { kind: "success"; data: CourseProgressSnapshot }
    | { kind: "unauthenticated" | "forbidden" | "not-found" | "unavailable" }
  >;
  workspace(
    bearer: string,
    courseId: string,
    signal: AbortSignal,
  ): Promise<
    | { kind: "success"; data: WorkspaceDescriptor }
    | { kind: "unauthenticated" | "forbidden" | "not-found" | "unavailable" }
  >;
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
