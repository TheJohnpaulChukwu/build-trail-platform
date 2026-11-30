import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SavedOutline } from "../src/features/settings/navigation.js";
afterEach(cleanup);
const courseId = "11111111-1111-4111-8111-111111111111",
  versionId = "22222222-2222-4222-8222-222222222222",
  milestoneId = "33333333-3333-4333-8333-333333333333";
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
it("loads collapsed outline and saves the selected stable milestone with its revision", async () => {
  let saved = workspace;
  const commands: unknown[] = [];
  const request = vi.fn(
    async (_id: string, _path: string, init?: RequestInit) => {
      if (!init?.method) return new Response(JSON.stringify(saved));
      const { command } = JSON.parse(String(init.body));
      commands.push(command);
      saved = {
        ...saved,
        expandedMilestoneIds: command.expandedMilestoneIds,
        navigationRevision: "1",
      };
      return new Response(
        JSON.stringify({
          ok: true,
          mutationId: command.mutationId,
          requestId: courseId,
          replayed: false,
          workspaceChanged: false,
          data: saved,
        }),
      );
    },
  );
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <SavedOutline
        accountId={versionId}
        request={request}
        courseId={courseId}
        versionId={versionId}
        milestones={[{ milestoneId, title: "Basics" }]}
      >
        {() => <p>Lesson</p>}
      </SavedOutline>
    </QueryClientProvider>,
  );
  await screen.findByText("Outline saved.");
  expect(screen.getByText("Basics").closest("details")?.open).toBe(false);
  fireEvent.click(screen.getByText("Basics"));
  fireEvent.click(screen.getByRole("button", { name: "Save outline" }));
  await waitFor(() => expect(commands).toHaveLength(1));
  expect(commands[0]).toMatchObject({
    expandedMilestoneIds: [milestoneId],
    expectedNavigationRevision: "0",
  });
  await screen.findByText("Outline saved.");
});

it("serializes section selections and retries the original command after an uncertain response", async () => {
  const { ResumePosition } =
    await import("../src/features/settings/navigation.js");
  const commands: Array<{ sectionId: string | null; mutationId: string }> = [];
  let first = true;
  const request = vi.fn(
    async (_id: string, _path: string, init?: RequestInit) => {
      const { command } = JSON.parse(String(init?.body));
      commands.push(command);
      if (first) {
        first = false;
        throw Error("offline");
      }
      return new Response(
        JSON.stringify({
          ok: true,
          mutationId: command.mutationId,
          requestId: courseId,
          replayed: false,
          workspaceChanged: false,
          data: {
            ...workspace,
            lastLessonId: milestoneId,
            lastSectionId: command.sectionId,
          },
        }),
      );
    },
  );
  const props = {
    accountId: versionId,
    request,
    courseId,
    versionId,
    lessonId: milestoneId,
    epoch: "0",
    initialSectionId: null,
  };
  const view = render(<ResumePosition {...props} sectionId={courseId} />);
  await screen.findByText("Retry reading position");
  view.rerender(<ResumePosition {...props} sectionId={versionId} />);
  fireEvent.click(screen.getByText("Retry reading position"));
  await waitFor(() => expect(commands).toHaveLength(3));
  expect(commands[1]).toEqual(commands[0]);
  expect(commands[2]!.sectionId).toBe(versionId);
  expect(commands[2]!.mutationId).not.toBe(commands[0]!.mutationId);
});
