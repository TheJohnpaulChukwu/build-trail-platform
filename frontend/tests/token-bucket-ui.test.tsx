import { afterEach, expect, it } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { TokenBucketDemo } from "../src/features/demos/token-bucket.js";
afterEach(cleanup);
it("steps through rejection, selects matching history bars, and resets", () => {
  render(<TokenBucketDemo preset="unit" />);
  for (let i = 0; i < 6; i++)
    fireEvent.click(screen.getByRole("button", { name: "Step" }));
  expect(screen.getByRole("status").textContent).toContain("reject");
  expect(screen.getByRole("status").textContent).toContain("2s");
  fireEvent.click(screen.getByRole("button", { name: "View event 1 at 0s" }));
  expect(screen.getByLabelText("Selected event diagram").textContent).toContain(
    "After: 4",
  );
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(1);
  expect(screen.getByRole("status").textContent).toContain("Reset");
});
it("switches presets and validates custom settings without losing the trace", () => {
  render(<TokenBucketDemo preset="weighted" />);
  fireEvent.click(screen.getByRole("button", { name: "Step" }));
  expect(screen.getByRole("status").textContent).toContain("2 tokens");
  fireEvent.change(screen.getByLabelText("Example"), {
    target: { value: "custom" },
  });
  fireEvent.change(screen.getByLabelText("Capacity (tokens)"), {
    target: { value: "0" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Apply settings and reset" }),
  );
  expect(screen.getByRole("alert").textContent).toContain("Capacity");
  fireEvent.change(screen.getByLabelText("Capacity (tokens)"), {
    target: { value: "5" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Apply settings and reset" }),
  );
  fireEvent.change(screen.getByLabelText("Request cost (tokens)"), {
    target: { value: "6" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send request" }));
  expect(screen.getByRole("alert").textContent).toContain("Impossible");
  expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(1);
  fireEvent.change(screen.getByLabelText("Request cost (tokens)"), {
    target: { value: "5" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send request" }));
  fireEvent.click(screen.getByRole("button", { name: "Advance time" }));
  expect(screen.getByText(/Projected balance for client A: 0.5/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Example"), {
    target: { value: "unit" },
  });
  expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(1);
});
it("does not display a positive sub-millisecond retry as zero", () => {
  render(<TokenBucketDemo preset="unit" />);
  fireEvent.change(screen.getByLabelText("Example"), {
    target: { value: "custom" },
  });
  fireEvent.change(screen.getByLabelText("Capacity (tokens)"), {
    target: { value: "1" },
  });
  fireEvent.change(screen.getByLabelText("Refill (tokens/second)"), {
    target: { value: "99.99" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Apply settings and reset" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Send request" }));
  fireEvent.change(screen.getByLabelText("Advance (seconds)"), {
    target: { value: ".01" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Advance time" }));
  fireEvent.click(screen.getByRole("button", { name: "Send request" }));
  expect(screen.getByRole("status").textContent).toContain("Retry in <0.001s");
  expect(screen.getByRole("status").textContent).toContain("Retry-After: 1s");
});
