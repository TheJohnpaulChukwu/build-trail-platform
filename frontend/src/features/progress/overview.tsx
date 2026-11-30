import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useAuth, type SessionRequest } from "../auth/context.js";
import { readCourseProgress } from "../../infrastructure/http/course-progress.js";
import {
  readOutline,
  resolveLesson,
} from "../../infrastructure/http/content.js";
import type { CourseProgressSnapshot } from "../../../../shared/contracts/progress-read.js";
import type { z } from "zod";
import type { OutlineSchema } from "../../../../shared/contracts/content/read.js";
import styles from "./progress.module.css";
type Outline = z.infer<typeof OutlineSchema>;
/** Summaries use only the enrolled edition's stable lesson IDs; optional and retired records cannot inflate required completion. */
export function summarizeCourse(
  outline: Outline,
  progress: CourseProgressSnapshot["progress"],
) {
  const milestones = new Map(
    outline.milestones.map((m) => [m.milestoneId, m.position]),
  );
  const lessons = [...outline.lessons].sort(
    (a, b) =>
      (milestones.get(a.milestoneId) ?? 0) -
        (milestones.get(b.milestoneId) ?? 0) ||
      a.position - b.position ||
      a.lessonId.localeCompare(b.lessonId),
  );
  const records = new Map(progress.map((p) => [p.lessonId, p]));
  const required = lessons.filter((l) => l.required),
    completed = required.filter(
      (l) => records.get(l.lessonId)?.status === "completed",
    ).length;
  return {
    lessons,
    required: required.length,
    completed,
    percent: required.length
      ? Math.round((completed / required.length) * 100)
      : null,
    review: lessons.filter((l) => records.get(l.lessonId)?.needsReview),
    fallback:
      lessons.find((l) => records.get(l.lessonId)?.status === "in_progress") ??
      lessons.find((l) => records.get(l.lessonId)?.status !== "completed") ??
      lessons[0],
  };
}
export function CourseProgressOverview({
  courseId,
  courseSlug,
}: {
  courseId: string;
  courseSlug: string;
}) {
  const auth = useAuth();
  if (auth.state.kind !== "authenticated")
    return (
      <p>
        <Link
          to={`/login?returnTo=${encodeURIComponent(`/courses/${courseSlug}`)}`}
        >
          Sign in to save and resume this course
        </Link>
      </p>
    );
  return (
    <SavedCourseProgress
      key={`${auth.state.account.userId}:${courseId}`}
      accountId={auth.state.account.userId}
      request={auth.request}
      courseId={courseId}
      courseSlug={courseSlug}
    />
  );
}
export function SavedCourseProgress({
  accountId,
  request,
  courseId,
  courseSlug,
}: {
  accountId: string;
  request: SessionRequest;
  courseId: string;
  courseSlug: string;
}) {
  const query = useQuery({
    queryKey: ["private", "/api/v1", accountId, "course-summary", courseId],
    queryFn: ({ signal }) =>
      readCourseProgress(request, accountId, courseId, signal),
    retry: false,
  });
  const versionId = query.data?.workspace.versionId ?? "";
  const outline = useQuery({
    queryKey: ["content", "/api/v1", "outline", courseId, versionId],
    queryFn: ({ signal }) => readOutline(courseId, versionId, signal),
    enabled: !!versionId,
    retry: false,
  });
  const summary =
    outline.data && query.data
      ? summarizeCourse(outline.data, query.data.progress)
      : null;
  const last = summary?.lessons.find(
    (l) => l.lessonId === query.data?.workspace.lastLessonId,
  );
  const target = last ?? summary?.fallback;
  const sectionId = last ? query.data?.workspace.lastSectionId : null;
  const lesson = useQuery({
    queryKey: [
      "content",
      "/api/v1",
      "lesson",
      courseId,
      versionId,
      target?.slug,
    ],
    queryFn: ({ signal }) =>
      resolveLesson(courseId, versionId, target!.slug, signal),
    enabled: !!target && !!sectionId,
    retry: false,
  });
  const anchor = lesson.data?.sections.find((s) => s.id === sectionId)?.anchor;
  const link = (slug: string) =>
    `/courses/${courseSlug}/lessons/${slug}?version=${versionId}`;
  if (query.isError || outline.isError)
    return (
      <section className={styles.panel} aria-label="Your course progress">
        <p role="alert">
          Saved course progress is unavailable. You can still browse lessons.
        </p>
        <button
          onClick={() =>
            void (query.isError ? query.refetch() : outline.refetch())
          }
        >
          Retry course progress
        </button>
      </section>
    );
  if (!query.data || !summary)
    return <p role="status">Loading your course progress…</p>;
  return (
    <section className={styles.panel} aria-label="Your course progress">
      <h2>Your course progress</h2>
      <p>
        {summary.completed} of {summary.required} required lessons complete
        {summary.percent === null ? "" : ` · ${summary.percent}%`}
      </p>
      {summary.percent !== null && (
        <progress
          aria-label="Required lessons completed"
          max={summary.required}
          value={summary.completed}
        />
      )}
      <p>
        Based on your saved edition. Optional lessons do not affect this total.
      </p>
      {target &&
        (sectionId && lesson.isPending ? (
          <p role="status">Finding your saved section…</p>
        ) : (
          <p>
            <Link to={`${link(target.slug)}${anchor ? `#${anchor}` : ""}`}>
              Continue: {target.title}
            </Link>
          </p>
        ))}
      {sectionId && lesson.isError && (
        <p>
          Your saved section could not be loaded; Continue opens the lesson from
          its beginning.
        </p>
      )}
      <h3>Needs review · {summary.review.length}</h3>
      {summary.review.length ? (
        <ul>
          {summary.review.map((l) => (
            <li key={l.lessonId}>
              <Link to={link(l.slug)}>{l.title}</Link>
            </li>
          ))}
        </ul>
      ) : (
        <p>No lessons marked for review.</p>
      )}
    </section>
  );
}
