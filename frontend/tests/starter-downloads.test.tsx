import { afterEach, it, expect, vi } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  DownloadButton,
  StarterDownloads,
} from "../src/features/reader/downloads.js";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const id = "11111111-1111-4111-8111-111111111111";
it("shows download errors without claiming a file was saved and allows retry", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("{}", { status: 503 })),
  );
  render(
    <DownloadButton
      href="/api/v1/content/archive"
      filename="starter.zip"
      archive
    >
      Download ZIP
    </DownloadButton>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Download ZIP" }));
  await screen.findByRole("alert");
  expect(screen.queryByText("Download started.")).toBeNull();
  expect(
    screen
      .getByRole("button", { name: "Download ZIP" })
      .hasAttribute("disabled"),
  ).toBe(false);
});
it("rejects an HTML fallback response rather than downloading it as a ZIP", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        new Response("<html/>", { headers: { "content-type": "text/html" } }),
      ),
  );
  render(
    <DownloadButton
      href="/api/v1/content/archive"
      filename="starter.zip"
      archive
    >
      Download ZIP
    </DownloadButton>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Download ZIP" }));
  await screen.findByRole("alert");
});
it("renders edition-specific filenames and nested paths from the inventory", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          courseId: id,
          versionId: id,
          version: "1.0.0",
          files: [
            {
              assetId: id,
              path: "course_tests/test_core.py",
              bytes: 20,
              sha256: "a".repeat(64),
            },
          ],
        }),
      ),
    ),
  );
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false, gcTime: 0 } },
        })
      }
    >
      <StarterDownloads courseId={id} versionId={id} />
    </QueryClientProvider>,
  );
  await screen.findByRole("button", { name: "course_tests/test_core.py" });
  expect(
    screen.getByRole("button", { name: "Download starter ZIP" }),
  ).toBeTruthy();
  expect(vi.mocked(fetch).mock.calls[0]?.[0]).toContain(`versionId=${id}`);
});
it("starts a real blob download using the server filename and prevents duplicate clicks", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response("print('hello')", {
        headers: {
          "content-type": "text/plain",
          "content-disposition":
            "attachment; filename*=UTF-8''starter%20file.py",
        },
      }),
    ),
  );
  const create = vi.fn().mockReturnValue("blob:test");
  Object.defineProperty(URL, "createObjectURL", {
    value: create,
    configurable: true,
  });
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("starter file.py");
      expect(this.href).toBe("blob:test");
    });
  render(<DownloadButton href="/api/v1/content/file">File</DownloadButton>);
  fireEvent.click(screen.getByRole("button", { name: "File" }));
  expect(
    screen.getByRole("button", { name: "File" }).hasAttribute("disabled"),
  ).toBe(true);
  await screen.findByText("Download started.");
  expect(create).toHaveBeenCalledOnce();
  expect(click).toHaveBeenCalledOnce();
});
it("rejects inventory from a different edition and can retry an empty edition", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            courseId: id,
            versionId: "22222222-2222-4222-8222-222222222222",
            version: "1.0.0",
            files: [],
          }),
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            courseId: id,
            versionId: id,
            version: "1.0.0",
            files: [],
          }),
        ),
      ),
  );
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false, gcTime: 0 } },
        })
      }
    >
      <StarterDownloads courseId={id} versionId={id} />
    </QueryClientProvider>,
  );
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Retry starter files" }));
  await screen.findByText("No starter files in this edition.");
  expect(
    screen.queryByRole("button", { name: "Download starter ZIP" }),
  ).toBeNull();
});
