import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ChecklistControls } from "../src/features/study/checklists.js";
import type { SessionRequest } from "../src/features/auth/port.js";
afterEach(cleanup);
const courseId = "11111111-1111-4111-8111-111111111111",
  versionId = "22222222-2222-4222-8222-222222222222",
  lessonId = "33333333-3333-4333-8333-333333333333",
  itemId = "44444444-4444-4444-8444-444444444444";
const workspace = {
  courseId,
  versionId,
  workspaceEpoch: "0",
  workspaceRevision: "1",
  navigationRevision: "0",
  lastLessonId: null,
  lastSectionId: null,
  expandedMilestoneIds: [],
  lastActivityAt: null,
};
function setup(mode = "ok") {
  let checked = false,
    failed = false;
  const bodies: unknown[] = [];
  const request: SessionRequest = vi.fn(async (_account, _path, init) => {
    if (!init?.method) {
      if (mode === "read-error") throw Error("offline");
      return new Response(
        JSON.stringify({
          workspace: {
            ...workspace,
            versionId: mode === "pin" ? itemId : versionId,
          },
          answers: [
            {
              lessonId,
              itemId,
              checked,
              revision: checked ? "2" : "1",
              updatedAt: "2026-11-29T12:00:00Z",
            },
          ],
        }),
      );
    }
    const body = JSON.parse(String(init.body));
    bodies.push(body);
    if (mode === "conflict")
      return new Response(
        JSON.stringify({
          ok: false,
          error: { code: "CONFLICT", message: "Changed", requestId: itemId },
        }),
        { status: 409 },
      );
    if (mode === "retry" && !failed) {
      failed = true;
      throw Error("lost response");
    }
    checked = body.checked;
    return new Response(
      JSON.stringify({
        ok: true,
        mutationId: body.mutationId,
        replayed: false,
        workspaceChanged: false,
        requestId: itemId,
        data: {
          courseId,
          lessonId,
          itemId,
          checked,
          workspaceEpoch: "0",
          workspaceRevision: "2",
          revision: "2",
          updatedAt: "2026-11-29T12:00:00Z",
        },
      }),
    );
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ChecklistControls
        courseId={courseId}
        versionId={versionId}
        lessonId={lessonId}
        items={[{ itemId, label: "Verify the result" }]}
        accountId={itemId}
        request={request}
      />
    </QueryClientProvider>,
  );
  return { bodies, request };
}
it("shows acknowledged answers and saves one item", async () => {
  const { bodies } = setup();
  const box = await screen.findByRole("checkbox");
  fireEvent.click(box);
  await waitFor(() => expect((box as HTMLInputElement).checked).toBe(true));
  expect(bodies).toHaveLength(1);
  expect(bodies[0]).toMatchObject({
    itemId,
    checked: true,
    expectedRevision: "1",
  });
});
it("retries the identical frozen command after an uncertain save", async () => {
  const { bodies } = setup("retry");
  fireEvent.click(await screen.findByRole("checkbox"));
  fireEvent.click(await screen.findByRole("button", { name: "Retry answer" }));
  await waitFor(() => expect(bodies).toHaveLength(2));
  expect(bodies[1]).toEqual(bodies[0]);
  await waitFor(() =>
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(
      true,
    ),
  );
});
it("requires explicit reload on conflict", async () => {
  const { bodies } = setup("conflict");
  fireEvent.click(await screen.findByRole("checkbox"));
  fireEvent.click(await screen.findByRole("button", { name: "Reload answer" }));
  await waitFor(() =>
    expect((screen.getByRole("checkbox") as HTMLInputElement).disabled).toBe(
      false,
    ),
  );
  expect(bodies).toHaveLength(1);
});
it.each(["read-error", "pin"])(
  "does not allow editing for %s",
  async (mode) => {
    setup(mode);
    await screen.findByText(
      mode === "pin" ? /different saved edition/ : /could not be loaded/,
    );
    expect(screen.queryByRole("checkbox")).toBeNull();
  },
);
