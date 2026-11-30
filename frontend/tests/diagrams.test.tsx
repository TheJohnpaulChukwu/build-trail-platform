import manifestSource from "../../content/public/rate-limiter-python/manifest.json?raw";
import { afterEach, expect, it } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { LessonVisual } from "../src/features/reader/visuals.js";
import type { Visual } from "../../shared/contracts/content/visuals.js";
afterEach(cleanup);
const base = {
  id: "11111111-1111-4111-8111-111111111111",
  sectionId: "22222222-2222-4222-8222-222222222222",
  sourceExample: "Worked example",
  caption: "A rejected request keeps its balance.",
  alternative: "At one second half a token is retained.",
};
it("renders authored trace values with a single accessible text/table alternative", () => {
  const visual: Visual = {
    ...base,
    rendererId: "state-trace",
    data: {
      unit: "tokens",
      maximum: 5,
      steps: [
        {
          label: "1s",
          before: 0.5,
          after: 0.5,
          decision: "reject",
          note: "Wait one second",
        },
      ],
    },
  };
  render(<LessonVisual visual={visual} />);
  expect(screen.getByText(base.caption)).toBeTruthy();
  expect(screen.getByText(base.alternative)).toBeTruthy();
  expect(screen.getByRole("table", { hidden: true })).toBeTruthy();
  expect(document.querySelector('[aria-hidden="true"]')).toBeTruthy();
  expect(
    document.querySelector('[data-bar="after"]')?.getAttribute("style"),
  ).toContain("10%");
});
it("renders flows, comparisons and legacy ledgers as inert content", () => {
  const step = { label: "Input", detail: "<script>alert(1)</script>" };
  for (const visual of [
    { ...base, rendererId: "process-flow", data: { steps: [step] } },
    {
      ...base,
      rendererId: "comparison",
      data: {
        lanes: [
          { label: "Local", steps: [step] },
          { label: "Shared", steps: [step] },
        ],
      },
    },
    {
      ...base,
      rendererId: "state-ledger",
      data: { columns: ["Count"], rows: [["5"]] },
    },
  ] as Visual[]) {
    const view = render(<LessonVisual visual={visual} />);
    expect(view.container.querySelector("script")).toBeNull();
    expect(screen.getByText(base.caption)).toBeTruthy();
    view.unmount();
  }
});
it("renders every authored course diagram with its equivalent tabular values", async () => {
  const { VisualSchema } =
    await import("../../shared/contracts/content/visuals.js");
  const manifest = JSON.parse(manifestSource) as {
    lessons: { visuals: unknown[] }[];
  };
  let count = 0;
  for (const lesson of manifest.lessons)
    for (const raw of lesson.visuals) {
      const visual = VisualSchema.parse(raw);
      if (visual.rendererId === "state-ledger") continue;
      const view = render(<LessonVisual visual={visual} />);
      expect(screen.getByRole("figure", { name: visual.caption })).toBeTruthy();
      expect(screen.getByText(visual.alternative)).toBeTruthy();
      expect(screen.getByRole("table", { hidden: true })).toBeTruthy();
      view.unmount();
      count++;
    }
  expect(count).toBe(30);
});
