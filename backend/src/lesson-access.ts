import type {
  SetChecklistCommand,
  SetChecklistResult,
} from "../../shared/contracts/checklist-answers.js";
import type {
  ProgressCommand,
  ProgressOperation,
  LessonProgressResult,
} from "../../shared/contracts/lesson-progress.js";
import type {
  StartLessonCommand,
  StartLessonResult,
} from "../../shared/contracts/start-lesson.js";

/** Executes caller-scoped lesson transactions; provider failures stay behind this boundary. */
export interface LessonAccess {
  checklist(
    bearer: string,
    command: SetChecklistCommand,
    signal: AbortSignal,
  ): Promise<
    | { kind: "result"; result: SetChecklistResult }
    | { kind: "unauthenticated" | "forbidden" | "unavailable" }
  >;
  edit(
    bearer: string,
    operation: ProgressOperation,
    command: ProgressCommand,
    signal: AbortSignal,
  ): Promise<
    | Readonly<{ kind: "result"; result: LessonProgressResult }>
    | Readonly<{ kind: "unauthenticated" | "forbidden" | "unavailable" }>
  >;
  start(
    bearer: string,
    command: StartLessonCommand,
    signal: AbortSignal,
  ): Promise<
    | Readonly<{ kind: "result"; result: StartLessonResult }>
    | Readonly<{ kind: "unauthenticated" | "forbidden" | "unavailable" }>
  >;
}
