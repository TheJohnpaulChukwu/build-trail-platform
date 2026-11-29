import { createClient } from "@supabase/supabase-js";
import { StartLessonResultSchema } from "../../../src/contracts/start-lesson.js";
import type { LessonAccess } from "../../lesson-access.js";
import type { ServerConfig } from "../../config.js";
import { verifyIdentity } from "./verify-identity.js";

export function createSupabaseLessonAccess(
  config: Pick<ServerConfig, "supabaseUrl" | "supabasePublishableKey">,
  fetcher: typeof fetch = fetch,
): LessonAccess {
  return {
    async start(bearer, command, signal) {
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
        const response = await client.rpc("start_lesson", { command });
        if (response.error)
          return {
            kind: response.error.code === "42501" ? "forbidden" : "unavailable",
          };
        const parsed = StartLessonResultSchema.safeParse(response.data);
        if (!parsed.success) return { kind: "unavailable" };
        if (
          parsed.data.ok &&
          (parsed.data.mutationId !== command.mutationId ||
            parsed.data.data.courseId !== command.courseId ||
            parsed.data.data.versionId !== command.versionId ||
            parsed.data.data.lessonId !== command.lessonId)
        )
          return { kind: "unavailable" };
        return { kind: "result", result: parsed.data };
      } catch {
        return { kind: "unavailable" };
      }
    },
  };
}
