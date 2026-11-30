import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { routes } from "../src/app/routes.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function open(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
describe("frontend bootstrap", () => {
  it("redirects the entry point to courses", async () => {
    const router = open("/");
    await screen.findByRole("heading", { name: "Courses" });
    expect(router.state.location.pathname).toBe("/courses");
  });
  it("shows a recovery link for unknown direct URLs", async () => {
    open("/missing/page");
    await screen.findByRole("heading", { name: "Page not found" });
    fireEvent.click(screen.getByRole("link", { name: "Back to courses" }));
    await screen.findByRole("heading", { name: "Courses" });
  });
  it("reads the existing API through a relative same-origin URL", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ status: "ok", release: "test" })),
      );
    vi.stubGlobal("fetch", fetcher);
    open("/connection");
    await screen.findByText("API reachable");
    expect(fetcher.mock.calls[0]?.[0]).toBe("/api/v1/health");
  });
  it("rejects a malformed response and lets the user retry", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ status: "not-ready" })),
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ status: "ok", release: "test" })),
        ),
    );
    open("/connection");
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Retry connection" }));
    await screen.findByText("API reachable");
  });
  it("does not report success for HTTP failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("Unavailable", { status: 503 })),
    );
    open("/connection");
    await screen.findByRole("alert");
    expect(screen.queryByText("API reachable")).toBeNull();
  });
});

describe("design foundation", () => {
  it("changes theme and restores the choice on a new mount", async () => {
    localStorage.clear();
    open("/courses");
    fireEvent.click(
      await screen.findByRole("button", { name: "Switch to dark theme" }),
    );
    expect(document.documentElement.dataset.theme).toBe("dark");
    cleanup();
    open("/courses");
    expect(
      await screen.findByRole("button", { name: "Switch to light theme" }),
    ).toBeTruthy();
    localStorage.clear();
  });
  it("keeps theme controls usable when browser storage is unavailable", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    open("/courses");
    fireEvent.click(
      await screen.findByRole("button", { name: "Switch to dark theme" }),
    );
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
  it("shows real excerpts and switches between the review lessons", async () => {
    open("/design-preview");
    await screen.findByRole("heading", { name: "Build a token bucket" });
    expect(
      screen.getByText(
        "A student may reasonably load several notes at once, but should not sustain unlimited traffic.",
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /01 Count requests/ }));
    await screen.findByRole("heading", {
      name: "Count requests and make a decision",
    });
    expect(document.activeElement?.tagName).toBe("H1");
    fireEvent.click(
      screen.getByRole("button", { name: /22 Implement an atomic/ }),
    );
    await screen.findByRole("heading", {
      name: "Implement an atomic Redis fixed window",
    });
    expect(
      screen.getByText(
        "Every application worker needs to consult the same allowance.",
      ),
    ).toBeTruthy();
  });
});

it("ignores an invalid cached theme", async () => {
  localStorage.setItem("buildtrail:theme", "unexpected");
  open("/courses");
  expect(
    await screen.findByRole("button", { name: "Switch to dark theme" }),
  ).toBeTruthy();
  localStorage.clear();
});
it("switches excerpts through the mobile lesson selector", async () => {
  open("/design-preview");
  const selector = await screen.findByLabelText("Preview lesson");
  fireEvent.change(selector, { target: { value: "22" } });
  await screen.findByRole("heading", {
    name: "Implement an atomic Redis fixed window",
  });
  expect(document.activeElement?.tagName).toBe("H1");
});
it("allows monospace reading without changing the code expression", async () => {
  open("/design-preview");
  fireEvent.change(await screen.findByLabelText("Reading font"), {
    target: { value: "mono" },
  });
  expect(screen.getByRole("article").dataset.readingFont).toBe("mono");
  expect(screen.getByLabelText("Python refill expression").textContent).toBe(
    "min(capacity, tokens + elapsed * refill_rate)",
  );
});

it("selects the matching token trace point and resets on lesson change", async () => {
  open("/design-preview");
  const first = await screen.findByRole("button", { name: "At 0s" });
  const diagram = screen.getByRole("img", { name: /Token balance/ });
  expect(first.getAttribute("aria-pressed")).toBe("true");
  for (const step of [1, 2, 0]) {
    fireEvent.click(screen.getByRole("button", { name: `At ${step}s` }));
    expect(
      diagram
        .querySelector('[data-selected="true"]')
        ?.getAttribute("data-point"),
    ).toBe(String(step));
    expect(
      screen
        .getByRole("button", { name: `At ${step}s` })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  }
  fireEvent.click(screen.getByRole("button", { name: "At 1s" }));
  expect(screen.getByRole("status").textContent).toContain("Reject");
  fireEvent.click(screen.getByRole("button", { name: /01 Count requests/ }));
  fireEvent.click(screen.getByRole("button", { name: /11 Build a token/ }));
  expect(
    screen.getByRole("button", { name: "At 0s" }).getAttribute("aria-pressed"),
  ).toBe("true");
});
