import { expect, it } from "vitest";
import { summarizeCourse } from "../src/features/progress/overview.js";
import type { z } from "zod";
import type { OutlineSchema } from "../../shared/contracts/content/read.js";
import type { CourseProgressSnapshot } from "../../shared/contracts/progress-read.js";
const outline = {
  courseId: "course",
  versionId: "edition",
  references: [],
  milestones: [{ milestoneId: "m", position: 0, title: "Milestone" }],
  lessons: [
    {
      lessonId: "a",
      milestoneId: "m",
      position: 0,
      title: "A",
      slug: "a",
      required: true,
    },
    {
      lessonId: "b",
      milestoneId: "m",
      position: 1,
      title: "B",
      slug: "b",
      required: true,
    },
    {
      lessonId: "c",
      milestoneId: "m",
      position: 2,
      title: "C",
      slug: "c",
      required: false,
    },
  ],
} satisfies z.infer<typeof OutlineSchema>;
const row = (
  lessonId: string,
  status: "completed" | "in_progress",
  needsReview = false,
): CourseProgressSnapshot["progress"][number] => ({
  lessonId,
  status,
  needsReview,
  revision: "1",
  completedAt: status === "completed" ? "2026-11-29T12:00:00Z" : null,
  completedVersionId: status === "completed" ? "old-edition" : null,
  updatedAt: "2026-11-29T12:00:00Z",
});
it("counts required stable IDs only, preserves earlier completion and finds review/continue", () => {
  const summary = summarizeCourse(outline, [
    row("a", "completed"),
    row("b", "in_progress", true),
    row("c", "completed"),
    row("retired", "completed", true),
  ]);
  expect(summary).toMatchObject({
    required: 2,
    completed: 1,
    percent: 50,
    fallback: { lessonId: "b" },
  });
  expect(summary.review.map((l) => l.lessonId)).toEqual(["b"]);
});
it("handles no progress, optional-only and empty editions without misleading division", () => {
  expect(summarizeCourse(outline, [])).toMatchObject({
    completed: 0,
    percent: 0,
    fallback: { lessonId: "a" },
  });
  expect(
    summarizeCourse(
      {
        ...outline,
        lessons: outline.lessons.map((l) => ({ ...l, required: false })),
      },
      [],
    ).percent,
  ).toBeNull();
  expect(summarizeCourse({ ...outline, lessons: [] }, [])).toMatchObject({
    completed: 0,
    required: 0,
    percent: null,
    fallback: undefined,
  });
});

it("renders the private saved edition and review link, and exposes retry on read failure", async () => {
  const { render, screen, cleanup } = await import("@testing-library/react");
  const { QueryClient, QueryClientProvider } =
    await import("@tanstack/react-query");
  const { MemoryRouter } = await import("react-router-dom");
  const { vi } = await import("vitest");
  const { SavedCourseProgress } =
    await import("../src/features/progress/overview.js");
  const id = "11111111-1111-4111-8111-111111111111",
    version = "22222222-2222-4222-8222-222222222222",
    lessonId = "33333333-3333-4333-8333-333333333333";
  const data = {
    ...outline,
    courseId: id,
    versionId: version,
    milestones: [{ milestoneId: id, title: "Milestone", position: 0 }],
    lessons: [{ ...outline.lessons[0]!, lessonId, milestoneId: id }],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(data))),
  );
  const request = vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          workspace: {
            courseId: id,
            versionId: version,
            workspaceEpoch: "0",
            workspaceRevision: "1",
            navigationRevision: "0",
            expandedMilestoneIds: [],
            lastLessonId: lessonId,
            lastSectionId: null,
            lastActivityAt: null,
          },
          progress: [{ ...row(lessonId, "in_progress", true) }],
        }),
      ),
  );
  const mount = () =>
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <MemoryRouter>
          <SavedCourseProgress
            accountId={id}
            request={request}
            courseId={id}
            courseSlug="test-course"
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  try {
    mount();
    expect(
      (await screen.findByRole("link", { name: "Continue: A" })).getAttribute(
        "href",
      ),
    ).toBe(`/courses/test-course/lessons/a?version=${version}`);
    expect(screen.getByText("Needs review · 1")).toBeTruthy();
    cleanup();
    request.mockImplementation(async () => {
      throw Error("offline");
    });
    mount();
    await screen.findByRole("button", { name: "Retry course progress" });
    expect(screen.queryByRole("link", { name: "Continue: A" })).toBeNull();
  } finally {
    cleanup();
    vi.unstubAllGlobals();
  }
});
