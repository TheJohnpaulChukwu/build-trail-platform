import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import {
  LessonDocument,
  ContentBlocks,
} from "../src/features/reader/document.js";
import {
  LessonSchema,
  OutlineSchema,
} from "../../shared/contracts/content/read.js";
const id = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const outline = OutlineSchema.parse({
  courseId: id,
  versionId: id,
  milestones: [],
  lessons: [],
  references: [{ referenceId: other, slug: "setup", title: "Setup" }],
});
const context = { courseSlug: "course", outline };
const lesson = LessonSchema.parse({
  courseId: id,
  versionId: id,
  lessonId: id,
  milestoneId: id,
  slug: "lesson",
  title: "Lesson",
  position: 0,
  required: true,
  ast: {
    schemaVersion: 1,
    blocks: [
      {
        type: "heading",
        level: 2,
        text: "Understand it",
        anchor: "understand",
      },
      {
        type: "paragraph",
        inlines: [{ type: "text", value: "Visible teaching" }],
      },
      { type: "heading", level: 2, text: "A small hint", anchor: "hint" },
      { type: "code", language: "python", text: 'print("<script>")' },
    ],
  },
  sections: [
    { id, anchor: "understand", start: 0, end: 2 },
    { id: other, anchor: "hint", start: 2, end: 4 },
  ],
  teaching: [
    { sectionId: id, stage: "understand", role: "explanation" },
    { sectionId: other, stage: "build", role: "hint" },
  ],
  items: [
    {
      itemId: id,
      kind: "section",
      label: "Understand it",
      position: 0,
      anchor: "understand",
    },
    {
      itemId: other,
      kind: "section",
      label: "A small hint",
      position: 1,
      anchor: "hint",
    },
  ],
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("renders authored sections in full/source order and filters stages without dropping hints", () => {
  render(
    <MemoryRouter>
      <LessonDocument lesson={lesson} context={context} />
    </MemoryRouter>,
  );
  expect(screen.getByText("Visible teaching")).toBeTruthy();
  expect(
    screen.getByText("A small hint", { selector: "summary" }).closest("details")
      ?.open,
  ).toBe(false);
  fireEvent.change(screen.getByLabelText("Reading view"), {
    target: { value: "build" },
  });
  expect(screen.queryByText("Visible teaching")).toBeNull();
  expect(
    screen.getByText("A small hint", { selector: "summary" }),
  ).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Reading view"), {
    target: { value: "full" },
  });
  expect(screen.getByText("Visible teaching")).toBeTruthy();
});
it("renders code as text and reports clipboard failure rather than claiming success", async () => {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
  });
  render(
    <MemoryRouter>
      <ContentBlocks
        blocks={[
          {
            type: "code",
            language: "python",
            text: "<script>alert(1)</script>",
          },
        ]}
        context={context}
      />
    </MemoryRouter>,
  );
  expect(document.querySelector("script")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Copy code" }));
  await screen.findByText("Copy failed. Select the code and copy it manually.");
});
it("resolves reference links inside the pinned edition and blocks unsafe URLs at render time", () => {
  render(
    <MemoryRouter>
      <ContentBlocks
        blocks={[
          {
            type: "paragraph",
            inlines: [
              {
                type: "link",
                destination: `reference:${other}#setup`,
                children: [{ type: "text", value: "Read setup" }],
              },
              {
                type: "link",
                destination: "javascript:alert(1)",
                children: [{ type: "text", value: "Bad link" }],
              },
            ],
          },
        ]}
        context={context}
      />
    </MemoryRouter>,
  );
  expect(
    screen.getByRole("link", { name: "Read setup" }).getAttribute("href"),
  ).toBe(`/courses/course/reference/setup?version=${id}#setup`);
  expect(screen.queryByRole("link", { name: "Bad link" })).toBeNull();
});
it("opens a directly linked hint and selects its stage without concealing the target", () => {
  render(
    <MemoryRouter initialEntries={["/lesson#hint"]}>
      <LessonDocument lesson={lesson} context={context} />
    </MemoryRouter>,
  );
  expect(
    screen.getByText("A small hint", { selector: "summary" }).closest("details")
      ?.open,
  ).toBe(true);
});
it("copies exact code and toggles wrapping only on request", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  render(
    <MemoryRouter>
      <ContentBlocks
        blocks={[{ type: "code", language: "python", text: "  print(1)\n" }]}
        context={context}
      />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Copy code" }));
  await screen.findByText("Copied.");
  expect(writeText).toHaveBeenCalledWith("  print(1)\n");
  const wrap = screen.getByRole("button", { name: "Wrap code" });
  fireEvent.click(wrap);
  expect(wrap.getAttribute("aria-pressed")).toBe("true");
});
it("keeps the edition query when linking to a section and applies reading controls", () => {
  render(
    <MemoryRouter
      initialEntries={[`/courses/course/lessons/lesson?version=${id}`]}
    >
      <LessonDocument lesson={lesson} context={context} />
    </MemoryRouter>,
  );
  expect(
    screen.getByRole("link", { name: "A small hint" }).getAttribute("href"),
  ).toContain(`?version=${id}#hint`);
  fireEvent.change(screen.getByLabelText("Text size"), {
    target: { value: "large" },
  });
  fireEvent.change(screen.getByLabelText("Reading font"), {
    target: { value: "mono" },
  });
  expect(
    document.querySelector('[data-size="large"][data-font="mono"]'),
  ).not.toBeNull();
});
it("rejects unknown or duplicated teaching sections", () => {
  expect(
    LessonSchema.safeParse({
      ...lesson,
      teaching: [lesson.teaching[0], lesson.teaching[0]],
    }).success,
  ).toBe(false);
  expect(
    LessonSchema.safeParse({
      ...lesson,
      teaching: [{ ...lesson.teaching[0], stage: "invented" }],
    }).success,
  ).toBe(false);
});
it("renders tables, lists and quotations semantically without loading image URLs", () => {
  render(
    <MemoryRouter>
      <ContentBlocks
        context={context}
        blocks={[
          {
            type: "table",
            headers: [[{ type: "text", value: "Time" }]],
            rows: [[[{ type: "inlineCode", value: "0.5" }]]],
          },
          {
            type: "list",
            ordered: true,
            start: 3,
            items: [
              {
                checked: false,
                blocks: [
                  {
                    type: "paragraph",
                    inlines: [
                      {
                        type: "strong",
                        children: [{ type: "text", value: "Check boundary" }],
                      },
                    ],
                  },
                ],
              },
            ],
          },
          {
            type: "blockquote",
            blocks: [
              {
                type: "paragraph",
                inlines: [
                  {
                    type: "emphasis",
                    children: [
                      { type: "text", value: "Consider the tradeoff" },
                    ],
                  },
                ],
              },
            ],
          },
          { type: "image", assetId: id, alt: "Tokens refill over time" },
          { type: "thematicBreak" },
        ]}
      />
    </MemoryRouter>,
  );
  expect(screen.getByRole("columnheader", { name: "Time" })).toBeTruthy();
  expect(screen.getByRole("region", { name: "Lesson table" }).tabIndex).toBe(0);
  expect(document.querySelector("ol")?.start).toBe(3);
  expect(screen.getByLabelText("Unchecked example")).toBeTruthy();
  expect(document.querySelector("blockquote em")?.textContent).toBe(
    "Consider the tradeoff",
  );
  expect(document.querySelector("img")).toBeNull();
});
it("pins authored starter links to the reader edition and reports unavailable downloads", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("{}", { status: 503 })),
  );
  render(
    <MemoryRouter>
      <ContentBlocks
        context={context}
        blocks={[
          {
            type: "paragraph",
            inlines: [
              {
                type: "link",
                destination: `asset:${other}`,
                children: [{ type: "text", value: "Starter code" }],
              },
            ],
          },
        ]}
      />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Starter code" }));
  await screen.findByRole("alert");
  expect(vi.mocked(fetch).mock.calls[0]?.[0]).toBe(
    `/api/v1/content/file?courseId=${id}&versionId=${id}&assetId=${other}`,
  );
});
it("keeps a reference title and authored anchor without a duplicate page heading", async () => {
  const { ReferenceDocument } =
    await import("../src/features/reader/document.js");
  render(
    <MemoryRouter initialEntries={["/reference#setup"]}>
      <ReferenceDocument
        title="Setup"
        blocks={[
          { type: "heading", level: 2, text: "Setup", anchor: "setup" },
          {
            type: "paragraph",
            inlines: [{ type: "text", value: "Install Python." }],
          },
        ]}
        context={context}
      />
    </MemoryRouter>,
  );
  expect(screen.queryByRole("heading", { name: "Setup", level: 2 })).toBeNull();
  expect(document.querySelector('[data-anchor="setup"]')).not.toBeNull();
  expect(document.activeElement).toBe(
    document.querySelector('[data-anchor="setup"]'),
  );
  expect(screen.getByText("Install Python.")).toBeTruthy();
});
it("keeps diagrams with their authored sections when switching reading stages", () => {
  const diagram = {
    id: "33333333-3333-4333-8333-333333333333",
    sectionId: id,
    rendererId: "process-flow",
    sourceExample: "Understand it",
    caption: "Read before updating",
    alternative: "Read then decide.",
    data: {
      steps: [
        { label: "Read", detail: "Observe current state" },
        { label: "Decide", detail: "Compare with limit" },
      ],
    },
  };
  const illustrated = LessonSchema.parse({
    ...lesson,
    teaching: lesson.teaching.map((t) => ({
      ...t,
      visuals: t.sectionId === id ? [diagram] : [],
    })),
  });
  render(
    <MemoryRouter>
      <LessonDocument lesson={illustrated} context={context} />
    </MemoryRouter>,
  );
  expect(screen.getByRole("figure", { name: diagram.caption })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Reading view"), {
    target: { value: "build" },
  });
  expect(screen.queryByRole("figure", { name: diagram.caption })).toBeNull();
  fireEvent.change(screen.getByLabelText("Reading view"), {
    target: { value: "understand" },
  });
  expect(screen.getByRole("figure", { name: diagram.caption })).toBeTruthy();
  expect(
    LessonSchema.safeParse({
      ...illustrated,
      teaching: illustrated.teaching.map((t) => ({
        ...t,
        visuals: t.sectionId === id ? [{ ...diagram, sectionId: other }] : [],
      })),
    }).success,
  ).toBe(false);
  expect(
    LessonSchema.safeParse({
      ...illustrated,
      teaching: illustrated.teaching.map((t) => ({
        ...t,
        visuals: t.sectionId === id ? [diagram, diagram] : [],
      })),
    }).success,
  ).toBe(false);
});

it("loads authored demos only in their section and validates preset bindings", async () => {
  const demo = { id: "token-bucket", sectionId: id, preset: "unit" };
  const interactive = LessonSchema.parse({
    ...lesson,
    teaching: lesson.teaching.map((t) => ({
      ...t,
      demos: t.sectionId === id ? [demo] : [],
    })),
  });
  render(
    <MemoryRouter>
      <LessonDocument lesson={interactive} context={context} />
    </MemoryRouter>,
  );
  expect(await screen.findByRole("button", { name: "Step" })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Reading view"), {
    target: { value: "build" },
  });
  expect(screen.queryByRole("button", { name: "Step" })).toBeNull();
  for (const invalid of [
    { ...demo, preset: "execute-code" },
    { ...demo, sectionId: other },
    { ...demo, script: "alert(1)" },
  ]) {
    expect(
      LessonSchema.safeParse({
        ...interactive,
        teaching: interactive.teaching.map((t) => ({
          ...t,
          demos: t.sectionId === id ? [invalid] : [],
        })),
      }).success,
    ).toBe(false);
  }
  expect(
    LessonSchema.safeParse({
      ...interactive,
      teaching: interactive.teaching.map((t) => ({
        ...t,
        demos: t.sectionId === id ? [demo, demo] : [],
      })),
    }).success,
  ).toBe(false);
});
