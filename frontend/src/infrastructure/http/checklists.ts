import type { SessionRequest } from "../../features/auth/port.js";
import {
  ChecklistReadSchema,
  type ProgressReadQuery,
} from "../../../../shared/contracts/progress-read.js";
import {
  SetChecklistResultSchema,
  type SetChecklistCommand,
} from "../../../../shared/contracts/checklist-answers.js";
import { ProgressError } from "./progress.js";
export async function readChecklists(
  request: SessionRequest,
  accountId: string,
  query: ProgressReadQuery,
  signal: AbortSignal,
) {
  const response = await request(
    accountId,
    `/api/v1/lessons/checklists?${new URLSearchParams(query)}`,
    { signal },
  );
  if (!response.ok) throw new ProgressError("RETRYABLE_FAILURE");
  const data = ChecklistReadSchema.parse(await response.json());
  if (
    data.workspace.courseId !== query.courseId ||
    data.answers.some((a) => a.lessonId !== query.lessonId)
  )
    throw new ProgressError("RETRYABLE_FAILURE");
  return data;
}
export async function writeChecklist(
  request: SessionRequest,
  accountId: string,
  command: SetChecklistCommand,
  signal: AbortSignal,
) {
  const response = await request(accountId, "/api/v1/lessons/checklist", {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": command.mutationId,
    },
    body: JSON.stringify(command),
  });
  const result = SetChecklistResultSchema.parse(await response.json());
  if (!result.ok)
    throw new ProgressError(result.error.code, result.error.retryAfterSeconds);
  if (
    !response.ok ||
    result.mutationId !== command.mutationId ||
    result.data.courseId !== command.courseId ||
    result.data.lessonId !== command.lessonId ||
    result.data.itemId !== command.itemId ||
    result.data.checked !== command.checked
  )
    throw new ProgressError("RETRYABLE_FAILURE");
  if (result.workspaceChanged) throw new ProgressError("WORKSPACE_CHANGED");
  return result;
}
