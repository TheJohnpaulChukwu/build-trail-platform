import type { SessionRequest } from "../../features/auth/port.js";
import {
  ProgressReadSchema,
  type ProgressReadQuery,
} from "../../../../shared/contracts/progress-read.js";
import {
  LessonProgressResultSchema,
  type ProgressCommand,
} from "../../../../shared/contracts/lesson-progress.js";
import {
  StartLessonResultSchema,
  type StartLessonCommand,
} from "../../../../shared/contracts/start-lesson.js";
export type ProgressIntent =
  | { operation: "start"; command: StartLessonCommand }
  | { operation: "status" | "review"; command: ProgressCommand };
export class ProgressError extends Error {
  constructor(
    public readonly code: string,
    public readonly retryAfterSeconds = 0,
  ) {
    super(code);
  }
}
export async function readProgress(
  request: SessionRequest,
  accountId: string,
  query: ProgressReadQuery,
  signal: AbortSignal,
) {
  const response = await request(
    accountId,
    `/api/v1/lessons/progress?${new URLSearchParams(query)}`,
    { signal },
  );
  if (!response.ok)
    throw new ProgressError(
      response.status === 401
        ? "UNAUTHENTICATED"
        : response.status === 403
          ? "FORBIDDEN"
          : response.status === 404
            ? "NOT_FOUND"
            : "RETRYABLE_FAILURE",
    );
  const data = ProgressReadSchema.parse(await response.json());
  if (
    data.workspace.courseId !== query.courseId ||
    (data.progress && data.progress.lessonId !== query.lessonId)
  )
    throw new ProgressError("RETRYABLE_FAILURE");
  return data;
}
/** Retries must pass the same frozen intent, including mutation ID and revision. */
export async function writeProgress(
  request: SessionRequest,
  accountId: string,
  intent: ProgressIntent,
  signal: AbortSignal,
) {
  const response = await request(
    accountId,
    `/api/v1/lessons/${intent.operation}`,
    {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": intent.command.mutationId,
      },
      body: JSON.stringify(intent.command),
    },
  );
  const schema =
    intent.operation === "start"
      ? StartLessonResultSchema
      : LessonProgressResultSchema;
  const result = schema.parse(await response.json());
  if (!result.ok)
    throw new ProgressError(result.error.code, result.error.retryAfterSeconds);
  if (
    !response.ok ||
    result.mutationId !== intent.command.mutationId ||
    result.data.courseId !== intent.command.courseId ||
    result.data.lessonId !== intent.command.lessonId ||
    ("versionId" in intent.command &&
      result.data.versionId !== intent.command.versionId)
  )
    throw new ProgressError("RETRYABLE_FAILURE");
  if (result.workspaceChanged) throw new ProgressError("WORKSPACE_CHANGED");
  return result;
}
