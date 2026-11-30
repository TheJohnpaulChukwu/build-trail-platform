import { createClient } from "@supabase/supabase-js";
import { ProgressReadSchema } from "../../../../shared/contracts/progress-read.js";
import { WorkspaceDescriptorSchema } from "../../../../shared/contracts/workspace-read.js";
import type { ProgressReadAccess } from "../../progress-read-access.js";
import type { ServerConfig } from "../../config.js";
import { verifyIdentity } from "./verify-identity.js";
/** Reads only the caller's RLS-filtered row; fences the multi-request snapshot against concurrent workspace changes. */
export function createProgressReadAccess(
  config: Pick<ServerConfig, "supabaseUrl" | "supabasePublishableKey">,
  fetcher: typeof fetch = fetch,
): ProgressReadAccess {
  return {
    async read(bearer, query, signal) {
      try {
        signal.throwIfAborted();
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
              fetch: (input, init) =>
                fetcher(input, {
                  ...init,
                  signal: init?.signal
                    ? AbortSignal.any([signal, init.signal])
                    : signal,
                }),
            },
          },
        );
        const identity = await verifyIdentity(
          client,
          bearer,
          `${config.supabaseUrl}/auth/v1`,
        );
        if (identity.kind !== "verified") return identity;
        const before = await client.rpc("read_workspace", {
          target_course_id: query.courseId,
        });
        if (before.error)
          return {
            kind:
              before.error.code === "42501"
                ? "forbidden"
                : before.error.code === "P0002"
                  ? "not-found"
                  : "unavailable",
          };
        const workspace = WorkspaceDescriptorSchema.parse(before.data);
        if (workspace.courseId !== query.courseId)
          return { kind: "unavailable" };
        // Cast bigint in PostgreSQL, before JSON decoding can lose precision.
        const row = await client
          .from("lesson_progress")
          .select(
            "lessonId:lesson_id,status,completedAt:completed_at,completedVersionId:completed_version_id,needsReview:needs_review,revision::text,updatedAt:updated_at",
          )
          .eq("course_id", query.courseId)
          .eq("lesson_id", query.lessonId)
          .maybeSingle();
        if (row.error) return { kind: "unavailable" };
        const after = await client.rpc("read_workspace", {
          target_course_id: query.courseId,
        });
        if (after.error) return { kind: "unavailable" };
        const latest = WorkspaceDescriptorSchema.parse(after.data);
        if (
          latest.courseId !== workspace.courseId ||
          latest.versionId !== workspace.versionId ||
          latest.workspaceEpoch !== workspace.workspaceEpoch ||
          latest.workspaceRevision !== workspace.workspaceRevision
        )
          return { kind: "unavailable" };
        const data = ProgressReadSchema.parse({
          workspace,
          progress: row.data,
        });
        if (data.progress && data.progress.lessonId !== query.lessonId)
          return { kind: "unavailable" };
        return { kind: "success", data };
      } catch {
        return { kind: "unavailable" };
      }
    },
  };
}
