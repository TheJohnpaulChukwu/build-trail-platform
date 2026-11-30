import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { routes } from "../src/app/routes.js";
const courseId = "10000000-0000-4000-8000-000000000001";
const versionId = "10000000-0000-4000-8000-000000000002";
const milestoneId = "10000000-0000-4000-8000-000000000003";
const course = {
  courseId,
  slug: "rate-limiter",
  edition: {
    courseId,
    versionId,
    version: "1.0.0",
    title: "Build a rate limiter",
    summary: "Learn through building.",
    language: "Python",
    prerequisites: [],
    metadata: {},
  },
};
const outline = {
  courseId,
  versionId,
  milestones: [{ milestoneId, title: "Foundations", position: 0 }],
  lessons: ["First lesson", "Second lesson"].map((title, i) => ({
    lessonId: `10000000-0000-4000-8000-00000000000${i + 4}`,
    milestoneId,
    title,
    slug: i ? "second" : "first",
    position: i,
    required: true,
  })),
  references: [],
};
function respond(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { status });
}
function setup(
  path = "/courses",
  transform: (value: unknown, input: string) => unknown = (value) => value,
) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) =>
      respond(
        transform(
          input.includes("/courses?")
            ? { courses: [course], nextCursor: null }
            : input.includes("/outline?")
              ? outline
              : course,
          input,
        ),
      ),
    ),
  );
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false, gcTime: 0 } },
        })
      }
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("opens a real catalogue entry and keeps the edition through next and previous navigation", async () => {
  const router = setup();
  fireEvent.click(
    await screen.findByRole("link", { name: "Build a rate limiter" }),
  );
  fireEvent.click(await screen.findByRole("link", { name: "Browse lessons" }));
  await screen.findByRole("heading", { name: "First lesson" });
  expect(screen.queryByRole("link", { name: /Previous lesson/ })).toBeNull();
  fireEvent.click(screen.getByRole("link", { name: /Next lesson/ }));
  await screen.findByRole("heading", { name: "Second lesson" });
  expect(router.state.location.search).toBe(`?version=${versionId}`);
  expect(screen.queryByRole("link", { name: /Next lesson/ })).toBeNull();
  fireEvent.click(screen.getByRole("link", { name: /Previous lesson/ }));
  await screen.findByRole("heading", { name: "First lesson" });
});
it("shows empty catalogue rather than a fake course", async () => {
  setup("/courses", () => ({ courses: [], nextCursor: null }));
  await screen.findByText("No courses published yet.");
});
it("rejects a mismatched outline edition", async () => {
  setup(`/courses/rate-limiter?version=${versionId}`, (v) =>
    v === outline ? { ...outline, versionId: courseId } : v,
  );
  await screen.findByRole("alert");
  expect(screen.queryByRole("link", { name: "First lesson" })).toBeNull();
});
it("rejects invalid version links before requesting content", async () => {
  setup("/courses/rate-limiter?version=invalid");
  await screen.findByText("Invalid course link.");
  expect(fetch).not.toHaveBeenCalled();
});
it("offers retry for malformed catalogue responses", async () => {
  setup("/courses", () => ({ courses: "bad" }));
  await screen.findByRole("alert");
  vi.mocked(fetch).mockResolvedValue(
    respond({ courses: [course], nextCursor: null }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByRole("link", { name: "Build a rate limiter" });
});
it("canonicalizes historical course and lesson links while retaining section and pin", async () => {
  const router = setup(
    `/courses/old-course/lessons/old-lesson?version=${versionId}#intro`,
  );
  vi.mocked(fetch).mockImplementation(async (input) => {
    const url = String(input);
    return respond(
      url.includes("/outline?")
        ? outline
        : url.includes("/lesson?")
          ? {
              ...outline.lessons[0],
              courseId,
              versionId,
              ast: { schemaVersion: 1, blocks: [] },
              sections: [],
              items: [],
            }
          : course,
    );
  });
  await screen.findByRole("heading", { name: "First lesson" });
  expect(router.state.location.pathname).toBe(
    "/courses/rate-limiter/lessons/first",
  );
  expect(router.state.location.hash).toBe("#intro");
});
it("does not replace an explicitly pinned earlier edition with the active edition", async () => {
  const old = "20000000-0000-4000-8000-000000000002";
  setup(`/courses/rate-limiter/lessons/first?version=${old}`, (v) =>
    v === outline ? { ...outline, versionId: old } : v,
  );
  await screen.findByRole("heading", { name: "First lesson" });
  expect(
    screen.getByRole("link", { name: /Next lesson/ }).getAttribute("href"),
  ).toContain(`version=${old}`);
  expect(screen.getByText(/You’re browsing an earlier edition/)).toBeTruthy();
});
it("shows an unavailable state for a missing lesson rather than substituting the first lesson", async () => {
  setup(`/courses/rate-limiter/lessons/missing?version=${versionId}`);
  vi.mocked(fetch).mockImplementation(async (input) =>
    String(input).includes("/outline?")
      ? respond(outline)
      : String(input).includes("/lesson?")
        ? respond({}, 404)
        : respond(course),
  );
  await screen.findByRole("heading", {
    name: "Lesson unavailable in this edition.",
  });
  expect(screen.queryByRole("heading", { name: "First lesson" })).toBeNull();
});
it("keeps existing catalogue entries when requesting another page", async () => {
  setup("/courses", () => ({ courses: [course], nextCursor: courseId }));
  await screen.findByRole("link", { name: "Build a rate limiter" });
  vi.mocked(fetch).mockResolvedValueOnce(
    respond({
      courses: [
        {
          ...course,
          courseId: versionId,
          slug: "second-course",
          edition: {
            ...course.edition,
            courseId: versionId,
            title: "Another course",
          },
        },
      ],
      nextCursor: null,
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "More courses" }));
  await screen.findByRole("link", { name: "Another course" });
  expect(
    screen.getByRole("link", { name: "Build a rate limiter" }),
  ).toBeTruthy();
  expect(vi.mocked(fetch).mock.calls.at(-1)?.[0]).toContain(
    `after=${courseId}`,
  );
});
it("orders lessons by milestone then position, including crossing milestone boundaries", async () => {
  const secondMilestone = "20000000-0000-4000-8000-000000000003";
  setup(`/courses/rate-limiter/lessons/first?version=${versionId}`, (v) =>
    v === outline
      ? {
          ...outline,
          milestones: [
            {
              milestoneId: secondMilestone,
              title: "Later milestone",
              position: 1,
            },
            ...outline.milestones,
          ],
          lessons: [
            {
              ...outline.lessons[1],
              milestoneId: secondMilestone,
              position: 0,
            },
            outline.lessons[0],
          ],
        }
      : v,
  );
  await screen.findByRole("heading", { name: "First lesson" });
  expect(
    screen.getByRole("link", { name: /Next lesson/ }).getAttribute("href"),
  ).toContain("/second?");
  expect(
    screen
      .getByRole("link", { name: "First lesson" })
      .getAttribute("aria-current"),
  ).toBe("page");
});
it("does not invent a starting lesson for an empty outline", async () => {
  setup(`/courses/rate-limiter?version=${versionId}`, (v) =>
    v === outline ? { ...outline, milestones: [], lessons: [] } : v,
  );
  await screen.findByText("No lessons in this edition.");
  expect(screen.queryByRole("link", { name: "Browse lessons" })).toBeNull();
});
it("shows a loading state and sends public cancellable no-store requests", async () => {
  setup();
  expect(screen.getByRole("status").textContent).toBe("Loading courses…");
  await screen.findByRole("link", { name: "Build a rate limiter" });
  const options = vi.mocked(fetch).mock.calls[0]?.[1];
  expect(options?.credentials).toBe("omit");
  expect(options?.cache).toBe("no-store");
  expect(options?.signal).toBeInstanceOf(AbortSignal);
});
it("loads the selected lesson body and lets readers hide the course outline", async () => {
  setup(
    `/courses/rate-limiter/lessons/first?version=${versionId}`,
    (value, input) =>
      input.includes("/lesson?")
        ? {
            ...outline.lessons[0],
            courseId,
            versionId,
            ast: {
              schemaVersion: 1,
              blocks: [
                {
                  type: "heading",
                  level: 2,
                  text: "Objective",
                  anchor: "objective",
                },
                {
                  type: "paragraph",
                  inlines: [{ type: "text", value: "The actual lesson body" }],
                },
              ],
            },
            sections: [
              { id: milestoneId, anchor: "objective", start: 0, end: 2 },
            ],
            items: [
              {
                itemId: milestoneId,
                kind: "section",
                label: "Objective",
                position: 0,
                anchor: "objective",
              },
            ],
          }
        : value,
  );
  await screen.findByText("The actual lesson body");
  fireEvent.click(
    screen.getByRole("button", { name: "Hide course navigation" }),
  );
  expect(
    screen.queryByRole("navigation", { name: "Course outline" }),
  ).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Show course navigation" }),
  );
  expect(
    screen.getByRole("navigation", { name: "Course outline" }),
  ).toBeTruthy();
});
it("loads a reference through its pinned direct route", async () => {
  setup(
    `/courses/rate-limiter/reference/setup?version=${versionId}`,
    (value, input) =>
      input.includes("/reference?")
        ? {
            courseId,
            versionId,
            referenceId: milestoneId,
            slug: "setup",
            title: "Setup guide",
            anchors: ["setup"],
            ast: {
              schemaVersion: 1,
              blocks: [
                {
                  type: "heading",
                  level: 2,
                  text: "Local setup",
                  anchor: "setup",
                },
                {
                  type: "paragraph",
                  inlines: [{ type: "text", value: "Real reference content" }],
                },
              ],
            },
          }
        : value,
  );
  await screen.findByRole("heading", { name: "Setup guide" });
  await screen.findByText("Real reference content");
});
it("opens the next lesson at its heading and updates the browser title", async () => {
  const scroll = vi.fn();
  const original = HTMLElement.prototype.scrollIntoView;
  HTMLElement.prototype.scrollIntoView = scroll;
  try {
    setup(
      `/courses/rate-limiter/lessons/first?version=${versionId}`,
      (value, input) => {
        if (!input.includes("/lesson?")) return value;
        const selected =
          outline.lessons[input.includes("slug=second") ? 1 : 0]!;
        return {
          ...selected,
          courseId,
          versionId,
          ast: { schemaVersion: 1, blocks: [] },
          sections: [],
          items: [],
          teaching: [],
        };
      },
    );
    await screen.findByLabelText("Reading view");
    expect(document.title).toBe("First lesson · BuildTrail");
    scroll.mockClear();
    fireEvent.click(screen.getByRole("link", { name: /Next lesson/ }));
    const heading = await screen.findByRole("heading", {
      name: "Second lesson",
      level: 1,
    });
    await vi.waitFor(() =>
      expect(document.title).toBe("Second lesson · BuildTrail"),
    );
    await vi.waitFor(() => expect(scroll.mock.contexts).toContain(heading));
    expect(document.activeElement).toBe(heading);
  } finally {
    HTMLElement.prototype.scrollIntoView = original;
  }
});

it("provides an explicit way out of focus mode without hiding the course overview", async () => {
  const settings = await import("../src/features/settings/preferences.js");
  const edit = vi.fn();
  vi.spyOn(settings, "useReadingPreferences").mockReturnValue({
    values: {
      theme: "light",
      readingSize: "normal",
      readingFont: "proportional",
      focus: true,
    },
    edit,
    save: async () => {},
    reload: async () => {},
    dirty: false,
    busy: false,
    disabled: false,
    message: "Saved",
    error: null,
    retryAt: 0,
    account: true,
  });
  setup(`/courses/rate-limiter/lessons/first?version=${versionId}`);
  const exit = await screen.findByRole("button", {
    name: "Exit focus mode and show course navigation",
  });
  fireEvent.click(exit);
  expect(edit).toHaveBeenCalledWith({ focus: false });
  cleanup();
  setup(`/courses/rate-limiter?version=${versionId}`);
  await screen.findByRole("heading", {
    level: 1,
    name: "Build a rate limiter",
  });
  expect(
    screen.getByRole("button", { name: "Hide course navigation" }),
  ).toBeTruthy();
});
