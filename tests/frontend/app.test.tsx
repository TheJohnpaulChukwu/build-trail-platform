import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { routes } from "../../src/app/routes.js";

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
