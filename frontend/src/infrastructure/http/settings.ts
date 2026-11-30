import type { SessionRequest } from "../../features/auth/port.js";
import { AccountContextSchema } from "../../../../shared/contracts/identity.js";
import { WorkspaceDescriptorSchema } from "../../../../shared/contracts/workspace-read.js";
import {
  SavePreferencesCommandSchema,
  SavePreferencesResultSchema,
  type SavePreferencesCommand,
} from "../../../../shared/contracts/account-settings.js";
import {
  NavigationResultSchema,
  TouchResumeCommandSchema,
  SaveNavigationCommandSchema,
  type TouchResumeCommand,
  type SaveNavigationCommand,
} from "../../../../shared/contracts/resume-navigation.js";
import { ProgressError } from "./progress.js";
export async function readPreferences(
  request: SessionRequest,
  accountId: string,
  signal: AbortSignal,
) {
  const response = await request(accountId, "/api/v1/me", { signal });
  if (!response.ok) throw new ProgressError("RETRYABLE_FAILURE");
  const account = AccountContextSchema.parse(await response.json());
  if (account.userId !== accountId) throw new ProgressError("FORBIDDEN");
  return account.preferences;
}
export async function readWorkspace(
  request: SessionRequest,
  accountId: string,
  courseId: string,
  signal: AbortSignal,
) {
  const response = await request(
    accountId,
    `/api/v1/lessons/workspace?${new URLSearchParams({ courseId })}`,
    { signal },
  );
  if (!response.ok) throw new ProgressError("RETRYABLE_FAILURE");
  const data = WorkspaceDescriptorSchema.parse(await response.json());
  if (data.courseId !== courseId) throw new ProgressError("RETRYABLE_FAILURE");
  return data;
}
export async function writePreferences(
  request: SessionRequest,
  accountId: string,
  command: SavePreferencesCommand,
  signal: AbortSignal,
) {
  SavePreferencesCommandSchema.parse(command);
  const response = await request(accountId, "/rpc/save_preferences", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command }),
  });
  const result = SavePreferencesResultSchema.parse(await response.json());
  if (!result.ok)
    throw new ProgressError(result.error.code, result.error.retryAfterSeconds);
  if (!response.ok || result.mutationId !== command.mutationId)
    throw new ProgressError("RETRYABLE_FAILURE");
  return result.data;
}
export type NavigationIntent =
  | { operation: "touch_resume"; command: TouchResumeCommand }
  | { operation: "save_navigation"; command: SaveNavigationCommand };
export async function writeNavigation(
  request: SessionRequest,
  accountId: string,
  intent: NavigationIntent,
  signal: AbortSignal,
) {
  (intent.operation === "touch_resume"
    ? TouchResumeCommandSchema
    : SaveNavigationCommandSchema
  ).parse(intent.command);
  const response = await request(accountId, `/rpc/${intent.operation}`, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command: intent.command }),
  });
  const result = NavigationResultSchema.parse(await response.json());
  if (!result.ok)
    throw new ProgressError(result.error.code, result.error.retryAfterSeconds);
  if (
    !response.ok ||
    result.mutationId !== intent.command.mutationId ||
    result.data.courseId !== intent.command.courseId ||
    result.data.versionId !== intent.command.versionId
  )
    throw new ProgressError("RETRYABLE_FAILURE");
  if (result.workspaceChanged) throw new ProgressError("WORKSPACE_CHANGED");
  return result.data;
}
