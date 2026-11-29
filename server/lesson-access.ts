import type {
  StartLessonCommand,
  StartLessonResult,
} from "../src/contracts/start-lesson.js";

/** Executes a caller-scoped start transaction; provider failures stay behind this boundary. */
export interface LessonAccess {
  start(
    bearer: string,
    command: StartLessonCommand,
    signal: AbortSignal,
  ): Promise<
    | Readonly<{ kind: "result"; result: StartLessonResult }>
    | Readonly<{ kind: "unauthenticated" | "forbidden" | "unavailable" }>
  >;
}
