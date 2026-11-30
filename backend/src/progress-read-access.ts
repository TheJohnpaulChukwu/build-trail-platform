import type {
  ProgressReadQuery,
  ProgressSnapshot,
  ChecklistSnapshot,
} from "../../shared/contracts/progress-read.js";
export interface ProgressReadAccess {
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
