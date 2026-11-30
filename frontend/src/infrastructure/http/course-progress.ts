import { CourseProgressSchema } from "../../../../shared/contracts/progress-read.js";
import type { SessionRequest } from "../../features/auth/port.js";
import { ProgressError } from "./progress.js";
export async function readCourseProgress(
  request: SessionRequest,
  accountId: string,
  courseId: string,
  signal: AbortSignal,
) {
  const response = await request(
    accountId,
    `/api/v1/lessons/summary?${new URLSearchParams({ courseId })}`,
    { signal },
  );
  if (!response.ok) throw new ProgressError("RETRYABLE_FAILURE");
  const data = CourseProgressSchema.parse(await response.json());
  if (data.workspace.courseId !== courseId)
    throw new ProgressError("RETRYABLE_FAILURE");
  return data;
}
