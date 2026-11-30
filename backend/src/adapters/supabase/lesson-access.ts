import {
  SetChecklistResultSchema,
  type SetChecklistCommand,
} from "../../../../shared/contracts/checklist-answers.js";
import type { SaveNoteResult } from "../../../../shared/contracts/lesson-notes.js";
import {
  LessonProgressResultSchema,
  type ProgressCommand,
  type ProgressOperation,
} from "../../../../shared/contracts/lesson-progress.js";
import type { StartLessonCommand } from "../../../../shared/contracts/start-lesson.js";
import type { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { StartLessonResultSchema } from "../../../../shared/contracts/start-lesson.js";
import type { LessonAccess } from "../../lesson-access.js";
import type { ServerConfig } from "../../config.js";
import { verifyIdentity } from "./verify-identity.js";

export function createSupabaseLessonAccess(
  config: Pick<ServerConfig, "supabaseUrl" | "supabasePublishableKey">,
  fetcher: typeof fetch = fetch,
): LessonAccess {
  async function execute<T extends SaveNoteResult>(
    bearer: string,
    operation: "start_lesson" | "set_checklist" | ProgressOperation,
    command: StartLessonCommand | ProgressCommand | SetChecklistCommand,
    signal: AbortSignal,
    schema: z.ZodType<T>,
  ): Promise<
    | Readonly<{ kind: "result"; result: T }>
    | Readonly<{ kind: "unauthenticated" | "forbidden" | "unavailable" }>
  > {
    try {
      signal.throwIfAborted();
      const boundedFetch: typeof fetch = (input, init) =>
        fetcher(input, {
          ...init,
          signal: init?.signal
            ? AbortSignal.any([signal, init.signal])
            : signal,
        });
      const client = createClient(
        config.supabaseUrl,
        config.supabasePublishableKey,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
          },
          global: {
            headers: { Authorization: `Bearer ${bearer}` },
            fetch: boundedFetch,
          },
        },
      );
      const identity = await verifyIdentity(
        client,
        bearer,
        `${config.supabaseUrl}/auth/v1`,
      );
      if (identity.kind !== "verified") return identity;
      signal.throwIfAborted();
      // The verified token remains the RPC actor; SQL resolves its application identity.
      const response = await client.rpc(operation, { command });
      if (response.error)
        return {
          kind: response.error.code === "42501" ? "forbidden" : "unavailable",
        };
      const parsed = schema.safeParse(response.data);
      if (!parsed.success) return { kind: "unavailable" };
      if (
        parsed.data.ok &&
        (parsed.data.mutationId !== command.mutationId ||
          parsed.data.data.courseId !== command.courseId ||
          ("versionId" in command &&
            (!("versionId" in parsed.data.data) ||
              parsed.data.data.versionId !== command.versionId)) ||
          parsed.data.data.lessonId !== command.lessonId ||
          ("itemId" in command &&
            (!("itemId" in parsed.data.data) ||
              parsed.data.data.itemId !== command.itemId)))
      )
        return { kind: "unavailable" };
      return { kind: "result", result: parsed.data };
    } catch {
      return { kind: "unavailable" };
    }
  }
  return {
    checklist: (bearer, command, signal) =>
      execute(
        bearer,
        "set_checklist",
        command,
        signal,
        SetChecklistResultSchema,
      ),
    start: (bearer, command, signal) =>
      execute(bearer, "start_lesson", command, signal, StartLessonResultSchema),
    edit: (bearer, operation, command, signal) =>
      execute(bearer, operation, command, signal, LessonProgressResultSchema),
  };
}
