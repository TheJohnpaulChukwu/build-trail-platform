import type { SessionRequest } from "../../features/auth/port.js";
import {
  NoteReadSchema,
  type ProgressReadQuery,
} from "../../../../shared/contracts/progress-read.js";
import {
  SaveNoteCommandSchema,
  SaveNoteResultSchema,
  type SaveNoteCommand,
} from "../../../../shared/contracts/lesson-notes.js";
import { ProgressError } from "./progress.js";
export async function readNote(
  request: SessionRequest,
  accountId: string,
  query: ProgressReadQuery,
  signal: AbortSignal,
) {
  const response = await request(
    accountId,
    `/api/v1/lessons/notes?${new URLSearchParams(query)}`,
    { signal },
  );
  if (!response.ok)
    throw new ProgressError(
      response.status === 401
        ? "UNAUTHENTICATED"
        : response.status === 403
          ? "FORBIDDEN"
          : "RETRYABLE_FAILURE",
    );
  const data = NoteReadSchema.parse(await response.json());
  if (
    data.workspace.courseId !== query.courseId ||
    (data.note && data.note.lessonId !== query.lessonId)
  )
    throw new ProgressError("RETRYABLE_FAILURE");
  return data;
}
/** Text uses the approved caller-token RPC path; no administrative credential or enlarged metadata HTTP body. */
export async function writeNote(
  request: SessionRequest,
  accountId: string,
  command: SaveNoteCommand,
  signal: AbortSignal,
) {
  SaveNoteCommandSchema.parse(command);
  const response = await request(accountId, "/rpc/save_note", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command }),
  });
  const result = SaveNoteResultSchema.parse(await response.json());
  if (!result.ok)
    throw new ProgressError(result.error.code, result.error.retryAfterSeconds);
  if (
    !response.ok ||
    result.mutationId !== command.mutationId ||
    result.data.courseId !== command.courseId ||
    result.data.lessonId !== command.lessonId
  )
    throw new ProgressError("RETRYABLE_FAILURE");
  if (result.workspaceChanged) throw new ProgressError("WORKSPACE_CHANGED");
  return result.data;
}
