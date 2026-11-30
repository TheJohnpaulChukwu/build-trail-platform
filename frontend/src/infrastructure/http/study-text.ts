import type { SessionRequest } from "../../features/auth/port.js";
import type { DraftScope } from "../drafts/notes.js";
import type { TextCommand } from "../../features/study/note-coordinator.js";
import {
  ReflectionReadSchema,
  EvidenceReadSchema,
} from "../../../../shared/contracts/progress-read.js";
import {
  SaveReflectionCommandSchema,
  SaveReflectionResultSchema,
} from "../../../../shared/contracts/lesson-reflections.js";
import {
  SaveNoteCommandSchema,
  SaveNoteResultSchema,
} from "../../../../shared/contracts/lesson-notes.js";
import { ProgressError } from "./progress.js";
import { readNote, writeNote } from "./notes.js";
export async function readStudyText(
  request: SessionRequest,
  scope: DraftScope,
  signal: AbortSignal,
) {
  const query = { courseId: scope.courseId, lessonId: scope.lessonId };
  if (scope.kind === "note")
    return readNote(request, scope.accountId, query, signal);
  const params = new URLSearchParams(query);
  if (scope.itemId) params.set("itemId", scope.itemId);
  const response = await request(
    scope.accountId,
    `/api/v1/lessons/${scope.kind}?${params}`,
    { signal },
  );
  if (!response.ok) throw new ProgressError("RETRYABLE_FAILURE");
  const raw: unknown = await response.json();
  if (scope.kind === "reflection") {
    const data = ReflectionReadSchema.parse(raw);
    if (
      data.workspace.courseId !== scope.courseId ||
      (data.answer &&
        (data.answer.lessonId !== scope.lessonId ||
          data.answer.itemId !== scope.itemId))
    )
      throw new ProgressError("RETRYABLE_FAILURE");
    const answer = data.answer;
    return {
      workspace: data.workspace,
      note: answer
        ? {
            lessonId: answer.lessonId,
            body: answer.body,
            revision: answer.revision,
            updatedAt: answer.updatedAt,
          }
        : null,
    };
  }
  const data = EvidenceReadSchema.parse(raw);
  if (
    data.workspace.courseId !== scope.courseId ||
    (data.evidence && data.evidence.lessonId !== scope.lessonId)
  )
    throw new ProgressError("RETRYABLE_FAILURE");
  return { workspace: data.workspace, note: data.evidence };
}
export async function writeStudyText(
  request: SessionRequest,
  scope: DraftScope,
  command: TextCommand,
  signal: AbortSignal,
) {
  if (
    command.courseId !== scope.courseId ||
    command.lessonId !== scope.lessonId ||
    command.itemId !== scope.itemId
  )
    throw new ProgressError("INVALID_INPUT");
  if (scope.kind === "note")
    return writeNote(request, scope.accountId, command, signal);
  const input =
    scope.kind === "reflection"
      ? SaveReflectionCommandSchema.parse(command)
      : SaveNoteCommandSchema.parse(command);
  const response = await request(scope.accountId, `/rpc/save_${scope.kind}`, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command: input }),
  });
  const raw: unknown = await response.json();
  const result =
    scope.kind === "reflection"
      ? SaveReflectionResultSchema.parse(raw)
      : SaveNoteResultSchema.parse(raw);
  if (!result.ok)
    throw new ProgressError(result.error.code, result.error.retryAfterSeconds);
  if (
    !response.ok ||
    result.mutationId !== command.mutationId ||
    result.data.courseId !== scope.courseId ||
    result.data.lessonId !== scope.lessonId ||
    (scope.kind === "reflection" &&
      (!("itemId" in result.data) || result.data.itemId !== scope.itemId))
  )
    throw new ProgressError("RETRYABLE_FAILURE");
  if (result.workspaceChanged) throw new ProgressError("WORKSPACE_CHANGED");
  return result.data;
}
