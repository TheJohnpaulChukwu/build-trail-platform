import { createClient } from "@supabase/supabase-js";
import {
  ProgressReadSchema,
  ChecklistReadSchema,
} from "../../../../shared/contracts/progress-read.js";
import type { ProgressReadQuery } from "../../../../shared/contracts/progress-read.js";
import { WorkspaceDescriptorSchema } from "../../../../shared/contracts/workspace-read.js";
import type { ProgressReadAccess } from "../../progress-read-access.js";
import type { ServerConfig } from "../../config.js";
import { verifyIdentity } from "./verify-identity.js";
/** Reads only the caller's RLS-filtered row; fences the multi-request snapshot against concurrent workspace changes. */
export function createProgressReadAccess(
  config: Pick<ServerConfig, "supabaseUrl" | "supabasePublishableKey">,
  fetcher: typeof fetch = fetch,
): ProgressReadAccess {
  async function read(
    bearer: string,
    query: ProgressReadQuery,
    signal: AbortSignal,
    checklist: boolean,
  ) {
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
        } as const;
      const workspace = WorkspaceDescriptorSchema.parse(before.data);
      if (workspace.courseId !== query.courseId)
        return { kind: "unavailable" } as const;
      // Cast bigint in PostgreSQL, before JSON decoding can lose precision.
      const row = await client
        .from(checklist ? "checklist_answers" : "lesson_progress")
        .select(
          checklist
            ? "lessonId:lesson_id,itemId:item_id,checked,revision::text,updatedAt:updated_at"
            : "lessonId:lesson_id,status,completedAt:completed_at,completedVersionId:completed_version_id,needsReview:needs_review,revision::text,updatedAt:updated_at",
        )
        .eq("course_id", query.courseId)
        .eq("lesson_id", query.lessonId)
        .limit(501);
      if (row.error) return { kind: "unavailable" } as const;
      const after = await client.rpc("read_workspace", {
        target_course_id: query.courseId,
      });
      if (after.error) return { kind: "unavailable" } as const;
      const latest = WorkspaceDescriptorSchema.parse(after.data);
      if (
        latest.courseId !== workspace.courseId ||
        latest.versionId !== workspace.versionId ||
        latest.workspaceEpoch !== workspace.workspaceEpoch ||
        latest.workspaceRevision !== workspace.workspaceRevision
      )
        return { kind: "unavailable" } as const;
      if (checklist) {
        const data = ChecklistReadSchema.parse({
          workspace,
          answers: row.data,
        });
        if (
          data.answers.some((a) => a.lessonId !== query.lessonId) ||
          new Set(data.answers.map((a) => a.itemId)).size !==
            data.answers.length
        )
          return { kind: "unavailable" } as const;
        return { kind: "success", data } as const;
      }
      if (row.data.length > 1) return { kind: "unavailable" } as const;
      const data = ProgressReadSchema.parse({
        workspace,
        progress: row.data[0] ?? null,
      });
      if (data.progress && data.progress.lessonId !== query.lessonId)
        return { kind: "unavailable" } as const;
      return { kind: "success", data } as const;
    } catch {
      return { kind: "unavailable" } as const;
    }
  }
  return {
    async read(bearer, query, signal) {
      const result = await read(bearer, query, signal, false);
      if (result.kind !== "success") return result;
      return { kind: "success", data: ProgressReadSchema.parse(result.data) };
    },
    async checklists(bearer, query, signal) {
      const result = await read(bearer, query, signal, true);
      if (result.kind !== "success") return result;
      return { kind: "success", data: ChecklistReadSchema.parse(result.data) };
    },
  };
}
