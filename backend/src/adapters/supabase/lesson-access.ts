import {
  LessonProgressResultSchema,
  type LessonProgressResult,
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
  async function execute<T extends LessonProgressResult>(
    bearer: string,
    operation: "start_lesson" | ProgressOperation,
    command: StartLessonCommand | ProgressCommand,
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
            parsed.data.data.versionId !== command.versionId) ||
          parsed.data.data.lessonId !== command.lessonId)
      )
        return { kind: "unavailable" };
      return { kind: "result", result: parsed.data };
    } catch {
      return { kind: "unavailable" };
    }
  }
  return {
    start: (bearer, command, signal) =>
      execute(bearer, "start_lesson", command, signal, StartLessonResultSchema),
    edit: (bearer, operation, command, signal) =>
      execute(bearer, operation, command, signal, LessonProgressResultSchema),
  };
}
