import { z } from "zod";
import { UuidSchema } from "../../../../shared/contracts/common.js";
import { createClient } from "@supabase/supabase-js";
import {
  CourseProgressSchema,
  ProgressReadSchema,
  ChecklistReadSchema,
  NoteReadSchema,
  ReflectionReadSchema,
  EvidenceReadSchema,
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
    query: ProgressReadQuery & { itemId?: string },
    signal: AbortSignal,
    kind:
      | "progress"
      | "checklists"
      | "notes"
      | "reflection"
      | "evidence"
      | "workspace"
      | "summary",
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
      if (kind === "workspace")
        return { kind: "success", data: workspace } as const;
      // Cast bigint in PostgreSQL, before JSON decoding can lose precision.
      const sources = {
        progress: {
          table: "lesson_progress",
          columns:
            "lessonId:lesson_id,status,completedAt:completed_at,completedVersionId:completed_version_id,needsReview:needs_review,revision::text,updatedAt:updated_at",
        },
        checklists: {
          table: "checklist_answers",
          columns:
            "lessonId:lesson_id,itemId:item_id,checked,revision::text,updatedAt:updated_at",
        },
        notes: {
          table: "lesson_notes",
          columns:
            "lessonId:lesson_id,body,revision::text,updatedAt:updated_at",
        },
        reflection: {
          table: "reflection_answers",
          columns:
            "lessonId:lesson_id,itemId:item_id,body,revision::text,updatedAt:updated_at",
        },
        evidence: {
          table: "lesson_evidence",
          columns:
            "lessonId:lesson_id,body,revision::text,updatedAt:updated_at",
        },
      } as const;
      const source = sources[kind === "summary" ? "progress" : kind];
      let lessonIds: string[] = [];
      if (kind === "summary") {
        const edition = await client
          .from("lesson_versions")
          .select("lessonId:lesson_id")
          .eq("course_id", query.courseId)
          .eq("version_id", workspace.versionId)
          .limit(201);
        if (edition.error) return { kind: "unavailable" } as const;
        lessonIds = z
          .array(z.strictObject({ lessonId: UuidSchema }))
          .max(200)
          .parse(edition.data)
          .map((l) => l.lessonId);
        if (!lessonIds.length || new Set(lessonIds).size !== lessonIds.length)
          return { kind: "unavailable" } as const;
      }
      const records = client
        .from(source.table)
        .select(source.columns)
        .eq("course_id", query.courseId)
        .limit(501);
      if (kind === "summary") records.in("lesson_id", lessonIds);
      else records.eq("lesson_id", query.lessonId);
      if (kind === "reflection") records.eq("item_id", query.itemId!);
      const row = await records;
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
      if (kind === "summary") {
        const data = CourseProgressSchema.parse({
          workspace,
          progress: row.data,
        });
        if (data.progress.some((p) => !lessonIds.includes(p.lessonId)))
          return { kind: "unavailable" } as const;
        return { kind: "success", data } as const;
      }
      if (kind === "checklists") {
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
      if (kind === "reflection") {
        const data = ReflectionReadSchema.parse({
          workspace,
          answer: row.data[0] ?? null,
        });
        if (
          data.answer &&
          (data.answer.lessonId !== query.lessonId ||
            data.answer.itemId !== query.itemId)
        )
          return { kind: "unavailable" } as const;
        return { kind: "success", data } as const;
      }
      if (kind === "evidence") {
        const data = EvidenceReadSchema.parse({
          workspace,
          evidence: row.data[0] ?? null,
        });
        if (data.evidence && data.evidence.lessonId !== query.lessonId)
          return { kind: "unavailable" } as const;
        return { kind: "success", data } as const;
      }
      if (kind === "notes") {
        const data = NoteReadSchema.parse({
          workspace,
          note: row.data[0] ?? null,
        });
        if (data.note && data.note.lessonId !== query.lessonId)
          return { kind: "unavailable" } as const;
        return { kind: "success", data } as const;
      }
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
    async summary(bearer, courseId, signal) {
      const result = await read(
        bearer,
        { courseId, lessonId: courseId },
        signal,
        "summary",
      );
      if (result.kind !== "success") return result;
      return { kind: "success", data: CourseProgressSchema.parse(result.data) };
    },
    async workspace(bearer, courseId, signal) {
      const result = await read(
        bearer,
        { courseId, lessonId: courseId },
        signal,
        "workspace",
      );
      if (result.kind !== "success") return result;
      return {
        kind: "success",
        data: WorkspaceDescriptorSchema.parse(result.data),
      };
    },
    async reflection(bearer, query, signal) {
      const result = await read(bearer, query, signal, "reflection");
      if (result.kind !== "success") return result;
      return { kind: "success", data: ReflectionReadSchema.parse(result.data) };
    },
    async evidence(bearer, query, signal) {
      const result = await read(bearer, query, signal, "evidence");
      if (result.kind !== "success") return result;
      return { kind: "success", data: EvidenceReadSchema.parse(result.data) };
    },
    async notes(bearer, query, signal) {
      const result = await read(bearer, query, signal, "notes");
      if (result.kind !== "success") return result;
      return { kind: "success", data: NoteReadSchema.parse(result.data) };
    },
    async read(bearer, query, signal) {
      const result = await read(bearer, query, signal, "progress");
      if (result.kind !== "success") return result;
      return { kind: "success", data: ProgressReadSchema.parse(result.data) };
    },
    async checklists(bearer, query, signal) {
      const result = await read(bearer, query, signal, "checklists");
      if (result.kind !== "success") return result;
      return { kind: "success", data: ChecklistReadSchema.parse(result.data) };
    },
  };
}
