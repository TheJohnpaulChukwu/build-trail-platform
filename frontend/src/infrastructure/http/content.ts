import { z } from "zod";
import {
  CatalogueSchema,
  CourseSchema,
  OutlineSchema,
  LessonSchema,
  ReferenceSchema,
} from "../../../../shared/contracts/content/read.js";
export class ContentUnavailable extends Error {}
async function read<T>(
  resource: string,
  params: Record<string, string>,
  schema: z.ZodType<T>,
  signal: AbortSignal,
): Promise<T> {
  const response = await fetch(
    `/api/v1/content/${resource}?${new URLSearchParams(params)}`,
    {
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      credentials: "omit",
      cache: "no-store",
      headers: { Accept: "application/json" },
    },
  );
  if (response.status === 404)
    throw new ContentUnavailable("Content unavailable");
  if (!response.ok) throw new Error("Content request failed");
  const data: unknown = await response.json();
  return schema.parse(data);
}
export const readCatalogue = (after: string | undefined, signal: AbortSignal) =>
  read(
    "courses",
    { limit: "50", ...(after ? { after } : {}) },
    CatalogueSchema,
    signal,
  );
export const readCourse = (slug: string, signal: AbortSignal) =>
  read("course", { slug }, CourseSchema, signal);
/** A response from another edition must never enter the requested edition's cache. */
export async function readOutline(
  courseId: string,
  versionId: string,
  signal: AbortSignal,
) {
  const data = await read(
    "outline",
    { courseId, versionId },
    OutlineSchema,
    signal,
  );
  if (data.courseId !== courseId || data.versionId !== versionId)
    throw new Error("Mismatched outline");
  return data;
}
export async function resolveLesson(
  courseId: string,
  versionId: string,
  slug: string,
  signal: AbortSignal,
) {
  const data = await read(
    "lesson",
    { courseId, versionId, slug },
    LessonSchema,
    signal,
  );
  if (data.courseId !== courseId || data.versionId !== versionId)
    throw new Error("Mismatched lesson");
  return data;
}

export async function readReference(
  courseId: string,
  versionId: string,
  slug: string,
  signal: AbortSignal,
) {
  const data = await read(
    "reference",
    { courseId, versionId, slug },
    ReferenceSchema,
    signal,
  );
  if (
    data.courseId !== courseId ||
    data.versionId !== versionId ||
    data.slug !== slug
  )
    throw new Error("Mismatched reference");
  return data;
}
