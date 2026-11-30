import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { ContentAccess } from "../../content-access.js";
import type { ServerConfig } from "../../config.js";
import {
  CatalogueSchema,
  CourseSchema,
  OutlineSchema,
  LessonSchema,
  ReferenceSchema,
} from "../../../../shared/contracts/content/read.js";
import { UuidSchema } from "../../../../shared/contracts/common.js";
const edition =
  "versionId:id,courseId:course_id,version:version_label,title,summary,language,prerequisites,metadata";
const course = `courseId:id,slug,edition:course_versions!courses_active_version_fk!inner(${edition})`;
const summary =
  "lessonId:lesson_id,milestoneId:milestone_id,slug,title,position,required";
const reference = "referenceId:reference_id,slug,title";

/** Always uses the public project identity: an owner's session cannot expose drafts here. */
export function createSupabaseContentAccess(
  config: Pick<ServerConfig, "supabaseUrl" | "supabasePublishableKey">,
  fetcher: typeof fetch = fetch,
): ContentAccess {
  return {
    async read(query, signal) {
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
        if (query.kind === "courses") {
          let request = client
            .from("courses")
            .select(course)
            .eq("visibility", "listed")
            .order("id")
            .limit(query.limit + 1);
          if (query.after) request = request.gt("id", query.after);
          const result = await request;
          if (result.error) return { kind: "unavailable" };
          const rows = z
            .array(CourseSchema)
            .max(query.limit + 1)
            .parse(result.data);
          const page = rows.slice(0, query.limit);
          return {
            kind: "success",
            data: CatalogueSchema.parse({
              courses: page,
              nextCursor:
                rows.length > query.limit ? page.at(-1)!.courseId : null,
            }),
          };
        }
        if (query.kind === "course") {
          const result = await client
            .from("course_routes")
            .select(`course:courses!inner(${course})`)
            .eq("slug", query.slug)
            .maybeSingle();
          if (result.error) return { kind: "unavailable" };
          if (!result.data) return { kind: "not-found" };
          const parsed = z
            .strictObject({ course: CourseSchema })
            .parse(result.data);
          return { kind: "success", data: parsed.course };
        }
        if (query.kind === "outline") {
          // One PostgREST statement sees one visibility snapshot; all children belong to this immutable version.
          const result = await client
            .from("course_versions")
            .select(
              `courseId:course_id,versionId:id,milestones:milestone_versions(milestoneId:milestone_id,title,position),lessons:lesson_versions(${summary}),references:reference_versions(${reference})`,
            )
            .eq("course_id", query.courseId)
            .eq("id", query.versionId)
            .maybeSingle();
          if (result.error) return { kind: "unavailable" };
          if (!result.data) return { kind: "not-found" };
          const data = OutlineSchema.parse(result.data);
          if (
            data.courseId !== query.courseId ||
            data.versionId !== query.versionId
          )
            return { kind: "unavailable" };
          data.milestones.sort(
            (a, b) =>
              a.position - b.position ||
              a.milestoneId.localeCompare(b.milestoneId),
          );
          data.lessons.sort(
            (a, b) =>
              a.position - b.position || a.lessonId.localeCompare(b.lessonId),
          );
          data.references.sort(
            (a, b) =>
              a.slug.localeCompare(b.slug) ||
              a.referenceId.localeCompare(b.referenceId),
          );
          return { kind: "success", data };
        }
        if (query.kind === "lesson") {
          const route = await client
            .from("lesson_routes")
            .select("lessonId:lesson_id")
            .eq("course_id", query.courseId)
            .eq("slug", query.slug)
            .maybeSingle();
          if (route.error) return { kind: "unavailable" };
          if (!route.data) return { kind: "not-found" };
          const { lessonId } = z
            .strictObject({ lessonId: UuidSchema })
            .parse(route.data);
          const result = await client
            .from("lesson_versions")
            .select(
              `courseId:course_id,versionId:version_id,${summary},ast:canonical_ast,sections:section_mapping,items:item_versions(itemId:item_id,kind,label,position,anchor)`,
            )
            .eq("course_id", query.courseId)
            .eq("version_id", query.versionId)
            .eq("lesson_id", lessonId)
            .maybeSingle();
          if (result.error) return { kind: "unavailable" };
          if (!result.data) return { kind: "not-found" };
          const teaching = await client.rpc("read_lesson_teaching", {
            target_course_id: query.courseId,
            target_version_id: query.versionId,
            target_lesson_id: lessonId,
          });
          if (teaching.error) return { kind: "unavailable" };
          if (teaching.data === null) return { kind: "not-found" };
          const data = LessonSchema.parse({
            ...result.data,
            teaching: teaching.data,
          });
          if (
            data.courseId !== query.courseId ||
            data.versionId !== query.versionId ||
            data.lessonId !== lessonId
          )
            return { kind: "unavailable" };
          data.items.sort(
            (a, b) =>
              a.kind.localeCompare(b.kind) ||
              a.position - b.position ||
              a.itemId.localeCompare(b.itemId),
          );
          return { kind: "success", data };
        }
        const result = await client
          .from("reference_versions")
          .select(
            `courseId:course_id,versionId:version_id,${reference},ast:canonical_ast,anchors`,
          )
          .eq("course_id", query.courseId)
          .eq("version_id", query.versionId)
          .eq("slug", query.slug)
          .maybeSingle();
        if (result.error) return { kind: "unavailable" };
        if (!result.data) return { kind: "not-found" };
        const data = ReferenceSchema.parse(result.data);
        if (
          data.courseId !== query.courseId ||
          data.versionId !== query.versionId ||
          data.slug !== query.slug
        )
          return { kind: "unavailable" };
        return { kind: "success", data };
      } catch {
        return { kind: "unavailable" };
      }
    },
  };
}
