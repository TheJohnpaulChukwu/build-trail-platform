import { expect, it } from "vitest";
import { VisualSchema } from "../../../shared/contracts/content/visuals.js";
const base = {
  id: "11111111-1111-4111-8111-111111111111",
  sectionId: "22222222-2222-4222-8222-222222222222",
  sourceExample: "Worked example",
  caption: "Count requests",
  alternative: "The sixth request rejects.",
};
it("validates registered visual families and rejects executable or inconsistent data", () => {
  const flow = {
    ...base,
    rendererId: "process-flow",
    data: {
      steps: [
        { label: "Read", detail: "Current count" },
        { label: "Decide", detail: "Compare with limit" },
      ],
    },
  };
  expect(VisualSchema.parse(flow)).toEqual(flow);
  const trace = {
    ...base,
    rendererId: "state-trace",
    data: {
      unit: "requests",
      maximum: 5,
      steps: [
        {
          label: "Sixth",
          before: 5,
          after: 5,
          decision: "reject",
          note: "No increment",
        },
      ],
    },
  };
  expect(VisualSchema.parse(trace)).toEqual(trace);
  expect(
    VisualSchema.safeParse({ ...trace, data: { ...trace.data, maximum: 0 } })
      .success,
  ).toBe(false);
  expect(
    VisualSchema.safeParse({
      ...trace,
      data: { ...trace.data, steps: [{ ...trace.data.steps[0], after: 6 }] },
    }).success,
  ).toBe(false);
  expect(
    VisualSchema.safeParse({ ...flow, rendererId: "uploaded-script" }).success,
  ).toBe(false);
  expect(
    VisualSchema.safeParse({
      ...flow,
      data: { ...flow.data, html: "<script/>" },
    }).success,
  ).toBe(false);
  expect(
    VisualSchema.safeParse({
      ...flow,
      data: { steps: Array(13).fill(flow.data.steps[0]) },
    }).success,
  ).toBe(false);
  expect(
    VisualSchema.parse({
      ...base,
      rendererId: "comparison",
      data: {
        lanes: [
          { label: "Before", steps: flow.data.steps },
          { label: "After", steps: flow.data.steps },
        ],
      },
    }),
  ).toBeTruthy();
  expect(
    VisualSchema.parse({
      ...base,
      rendererId: "state-ledger",
      data: { columns: ["Count"], rows: [["5"]] },
    }),
  ).toBeTruthy();
  expect(
    VisualSchema.safeParse({
      ...base,
      rendererId: "state-ledger",
      data: { columns: ["Count"], rows: [["5", "6"]] },
    }).success,
  ).toBe(false);
});
