import type {
  ProgressReadQuery,
  ProgressSnapshot,
} from "../../shared/contracts/progress-read.js";
export interface ProgressReadAccess {
  read(
    bearer: string,
    query: ProgressReadQuery,
    signal: AbortSignal,
  ): Promise<
    | { kind: "success"; data: ProgressSnapshot }
    | { kind: "unauthenticated" | "forbidden" | "not-found" | "unavailable" }
  >;
}
