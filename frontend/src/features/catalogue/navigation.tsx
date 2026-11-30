import { useReadingPreferences } from "../settings/preferences.js";
import { CourseProgressOverview } from "../progress/overview.js";
import { CourseOutline } from "../settings/navigation.js";
import { LessonNotes } from "../study/notes.js";
import { LessonChecklists } from "../study/checklists.js";
import { LessonProgress } from "../progress/controls.js";
import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  Link,
  Navigate,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { UuidSchema } from "../../../../shared/contracts/common.js";
import {
  ContentUnavailable,
  readCatalogue,
  readCourse,
  readOutline,
  resolveLesson,
  readReference,
} from "../../infrastructure/http/content.js";
import { LessonDocument, ReferenceDocument } from "../reader/document.js";
import styles from "./navigation.module.css";
import { StarterDownloads } from "../reader/downloads.js";
function Failure({ error, retry }: { error: Error; retry: () => unknown }) {
  return (
    <div role="alert">
      <p>
        {error instanceof ContentUnavailable
          ? "This course or lesson is no longer available."
          : "Could not load course content."}
      </p>
      <button onClick={() => void retry()}>Retry</button>{" "}
      <Link to="/courses">Back to courses</Link>
    </div>
  );
}
export function Courses() {
  const query = useInfiniteQuery({
    queryKey: ["content", "/api/v1", "courses"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => readCatalogue(pageParam, signal),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    retry: false,
  });
  const courses = query.data?.pages.flatMap((page) => page.courses) ?? [];
  return (
    <section className={styles.library}>
      <title>Courses · BuildTrail</title>
      <p className={styles.label}>YOUR LEARNING SPACE</p>
      <h1>Courses</h1>
      <p>Choose a course and explore what you’ll build.</p>
      {query.isPending && <p role="status">Loading courses…</p>}
      {query.isError && <Failure error={query.error} retry={query.refetch} />}
      {query.isSuccess && courses.length === 0 && (
        <p>No courses published yet.</p>
      )}
      <div className={styles.courses}>
        {courses.map((course) => (
          <article key={course.courseId}>
            <p className={styles.label}>
              {course.edition.language} · v{course.edition.version}
            </p>
            <h2>
              <Link
                to={`/courses/${course.slug}?version=${course.edition.versionId}`}
              >
                {course.edition.title}
              </Link>
            </h2>
            <p>{course.edition.summary}</p>
          </article>
        ))}
      </div>
      {query.hasNextPage && (
        <button
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? "Loading…" : "More courses"}
        </button>
      )}
    </section>
  );
}
export function CourseNavigation() {
  const { courseSlug = "", lessonSlug, referenceSlug } = useParams();
  const [params] = useSearchParams();
  const version = params.get("version");
  if (
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(courseSlug) ||
    courseSlug.length > 80 ||
    params.getAll("version").length > 1 ||
    (version !== null && !UuidSchema.safeParse(version).success)
  )
    return (
      <section className={styles.library}>
        <title>Invalid course link · BuildTrail</title>
        <h1>Invalid course link.</h1>
        <Link to="/courses">Back to courses</Link>
      </section>
    );
  return (
    <CoursePage
      courseSlug={courseSlug}
      lessonSlug={lessonSlug}
      referenceSlug={referenceSlug}
      version={version?.toLowerCase() ?? null}
    />
  );
}
function CoursePage({
  courseSlug,
  lessonSlug,
  referenceSlug,
  version,
}: {
  courseSlug: string;
  lessonSlug: string | undefined;
  referenceSlug: string | undefined;
  version: string | null;
}) {
  const location = useLocation();
  const preferences = useReadingPreferences();
  const focus = !!lessonSlug && !!preferences?.values.focus;
  const [outlineVisible, setShowOutline] = useState(
    () =>
      typeof matchMedia !== "function" ||
      matchMedia("(min-width: 900px)").matches,
  );
  const showOutline = outlineVisible && !focus;
  const heading = useRef<HTMLHeadingElement>(null);
  const course = useQuery({
    queryKey: ["content", "/api/v1", "course", courseSlug],
    queryFn: ({ signal }) => readCourse(courseSlug, signal),
    retry: false,
  });
  const courseId = course.data?.courseId ?? "";
  const pin = version ?? course.data?.edition.versionId ?? "";
  const outline = useQuery({
    queryKey: ["content", "/api/v1", "outline", courseId, pin],
    queryFn: ({ signal }) => readOutline(courseId, pin, signal),
    enabled: !!courseId && !!pin,
    retry: false,
  });
  const knownLesson = outline.data?.lessons.find(
    (lesson) => lesson.slug === lessonSlug,
  );
  const alias = useQuery({
    queryKey: ["content", "/api/v1", "lesson", courseId, pin, lessonSlug],
    queryFn: ({ signal }) =>
      resolveLesson(courseId, pin, lessonSlug ?? "", signal),
    enabled: !!outline.data && !!lessonSlug,
    retry: false,
  });
  const reference = useQuery({
    queryKey: ["content", "/api/v1", "reference", courseId, pin, referenceSlug],
    queryFn: ({ signal }) =>
      readReference(courseId, pin, referenceSlug ?? "", signal),
    enabled: !!outline.data && !!referenceSlug,
    retry: false,
  });
  const ready =
    !!course.data &&
    !!outline.data &&
    (!lessonSlug || (!!knownLesson && !!alias.data)) &&
    (!referenceSlug || !!reference.data);
  useEffect(() => {
    if (ready && !location.hash) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView?.({ block: "start" });
    }
  }, [ready, location.pathname, location.search, location.hash]);
  if (course.isError)
    return (
      <section className={styles.library}>
        <Failure error={course.error} retry={course.refetch} />
      </section>
    );
  if (outline.isError)
    return (
      <section className={styles.library}>
        <Failure error={outline.error} retry={outline.refetch} />
      </section>
    );
  if (!course.data || !outline.data)
    return <p role="status">Loading course outline…</p>;
  const base = `/courses/${course.data.slug}`;
  const link = (slug?: string) =>
    `${base}${slug ? `/lessons/${slug}` : ""}?version=${pin}`;
  if (!version || courseSlug !== course.data.slug)
    return (
      <Navigate
        replace
        to={`${referenceSlug ? `${base}/reference/${referenceSlug}?version=${pin}` : link(lessonSlug)}${location.hash}`}
      />
    );
  if (lessonSlug && !knownLesson) {
    const canonical = outline.data.lessons.find(
      (lesson) => lesson.lessonId === alias.data?.lessonId,
    );
    if (canonical)
      return (
        <Navigate replace to={`${link(canonical.slug)}${location.hash}`} />
      );
    if (alias.isError || alias.isSuccess)
      return (
        <section className={styles.library}>
          <h1>Lesson unavailable in this edition.</h1>
          <Link to={link()}>View course outline</Link>
          {alias.isError && !(alias.error instanceof ContentUnavailable) && (
            <Failure error={alias.error} retry={alias.refetch} />
          )}
        </section>
      );
    return <p role="status">Finding lesson…</p>;
  }
  const milestones = [...outline.data.milestones].sort(
    (a, b) =>
      a.position - b.position || a.milestoneId.localeCompare(b.milestoneId),
  );
  const lessons = milestones.flatMap((m) =>
    outline.data.lessons
      .filter((l) => l.milestoneId === m.milestoneId)
      .sort(
        (a, b) =>
          a.position - b.position || a.lessonId.localeCompare(b.lessonId),
      ),
  );
  const index = lessons.findIndex((l) => l.lessonId === knownLesson?.lessonId);
  const previous = lessons[index - 1];
  const next = lessons[index + 1];
  const retained = pin !== course.data.edition.versionId;
  const pageTitle = referenceSlug
    ? (reference.data?.title ?? "Reference")
    : (knownLesson?.title ??
      (retained ? "Course outline" : course.data.edition.title));
  return (
    <>
      <title>{`${pageTitle} · BuildTrail`}</title>
      <div className={styles.navigationToggle}>
        <button
          aria-expanded={showOutline}
          aria-controls="course-navigation"
          disabled={focus && preferences?.disabled}
          onClick={() => {
            if (focus) preferences?.edit({ focus: false });
            setShowOutline(!showOutline);
          }}
        >
          {focus
            ? "Exit focus mode and show course navigation"
            : showOutline
              ? "Hide course navigation"
              : "Show course navigation"}
        </button>
      </div>
      <div className={styles.layout} data-outline={showOutline}>
        <aside
          id="course-navigation"
          hidden={!showOutline}
          className={styles.outline}
        >
          <Link to="/courses">← All courses</Link>
          <h2>
            <Link to={link()}>
              {retained ? "Course outline" : course.data.edition.title}
            </Link>
          </h2>
          <p className={styles.label}>
            {retained
              ? "Earlier edition"
              : `Edition ${course.data.edition.version}`}
          </p>
          <nav aria-label="Course outline">
            <CourseOutline
              courseId={courseId}
              versionId={pin}
              milestones={milestones}
            >
              {(milestoneId) => (
                <ol>
                  {lessons
                    .filter((l) => l.milestoneId === milestoneId)
                    .map((l) => (
                      <li key={l.lessonId}>
                        <Link
                          aria-current={
                            l.lessonId === knownLesson?.lessonId
                              ? "page"
                              : undefined
                          }
                          to={link(l.slug)}
                        >
                          {l.title}
                          {!l.required && <small> · Optional</small>}
                        </Link>
                      </li>
                    ))}
                </ol>
              )}
            </CourseOutline>
          </nav>
          {outline.data.references.length > 0 && (
            <nav aria-label="Course references">
              <h3>References</h3>
              {outline.data.references.map((r) => (
                <p key={r.referenceId}>
                  <Link to={`${base}/reference/${r.slug}?version=${pin}`}>
                    {r.title}
                  </Link>
                </p>
              ))}
            </nav>
          )}
        </aside>
        <section className={styles.reader}>
          {retained && (
            <p className={styles.notice}>
              You’re browsing an earlier edition.{" "}
              <Link to={`${base}?version=${course.data.edition.versionId}`}>
                View current edition
              </Link>
            </p>
          )}
          <p className={styles.label}>
            {knownLesson
              ? `LESSON ${index + 1} OF ${lessons.length}`
              : referenceSlug
                ? "REFERENCE"
                : "COURSE OVERVIEW"}
          </p>
          <h1 ref={heading} tabIndex={-1}>
            {pageTitle}
          </h1>
          {referenceSlug ? (
            reference.isError ? (
              <Failure error={reference.error} retry={reference.refetch} />
            ) : reference.data ? (
              <ReferenceDocument
                key={`${pin}:${reference.data.referenceId}`}
                title={reference.data.title}
                blocks={reference.data.ast.blocks}
                context={{
                  courseSlug: course.data.slug,
                  outline: outline.data,
                }}
              />
            ) : (
              <p role="status">Loading reference…</p>
            )
          ) : knownLesson ? (
            <>
              {alias.isError ? (
                <Failure error={alias.error} retry={alias.refetch} />
              ) : alias.data ? (
                alias.data.lessonId === knownLesson.lessonId ? (
                  <>
                    <LessonProgress
                      courseId={courseId}
                      versionId={pin}
                      lessonId={knownLesson.lessonId}
                      sectionId={
                        alias.data.sections.find(
                          (s) => `#${s.anchor}` === location.hash,
                        )?.id ?? null
                      }
                    />
                    <LessonChecklists
                      courseId={courseId}
                      versionId={pin}
                      lessonId={knownLesson.lessonId}
                      items={alias.data.items.filter(
                        (i) => i.kind === "checklist",
                      )}
                    />
                    <LessonDocument
                      key={`${pin}:${knownLesson.lessonId}`}
                      lesson={alias.data}
                      context={{
                        courseSlug: course.data.slug,
                        outline: outline.data,
                      }}
                    />
                    <LessonNotes
                      courseId={courseId}
                      versionId={pin}
                      lessonId={knownLesson.lessonId}
                    />
                    {alias.data.items
                      .filter((i) => i.kind === "reflection")
                      .map((item) => (
                        <LessonNotes
                          key={item.itemId}
                          courseId={courseId}
                          versionId={pin}
                          lessonId={knownLesson.lessonId}
                          kind="reflection"
                          itemId={item.itemId}
                          label={item.label}
                        />
                      ))}
                    <LessonNotes
                      courseId={courseId}
                      versionId={pin}
                      lessonId={knownLesson.lessonId}
                      kind="evidence"
                      label="Your evidence (plain text)"
                    />
                  </>
                ) : (
                  <p role="alert">
                    The lesson response does not match this link.
                  </p>
                )
              ) : (
                <p role="status">Loading lesson…</p>
              )}
              <nav className={styles.pager} aria-label="Lesson navigation">
                {previous && (
                  <Link to={link(previous.slug)}>
                    ← Previous lesson: {previous.title}
                  </Link>
                )}
                {next && (
                  <Link to={link(next.slug)}>Next lesson: {next.title} →</Link>
                )}
              </nav>
            </>
          ) : (
            <>
              <CourseProgressOverview
                courseId={courseId}
                courseSlug={course.data.slug}
              />
              {!retained && (
                <>
                  <p>{course.data.edition.summary}</p>
                  {course.data.edition.prerequisites.length > 0 && (
                    <>
                      <h2>Before you begin</h2>
                      <ul>
                        {course.data.edition.prerequisites.map((p) => (
                          <li key={p}>{p}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </>
              )}
              <p>
                {lessons.length} lessons · {milestones.length} milestones
              </p>
              {lessons[0] ? (
                <Link className={styles.action} to={link(lessons[0].slug)}>
                  Browse lessons
                </Link>
              ) : (
                <p>No lessons in this edition.</p>
              )}
              <StarterDownloads key={pin} courseId={courseId} versionId={pin} />
            </>
          )}
        </section>
      </div>
    </>
  );
}
