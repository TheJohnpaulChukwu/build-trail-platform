import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
  fireEvent,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "../src/features/auth/context.js";
import { safeReturnPath } from "../src/features/auth/return-path.js";
import { noteDrafts } from "../src/infrastructure/drafts/notes.js";
import { beforeEach } from "vitest";
beforeEach(() => {
  vi.spyOn(noteDrafts, "list").mockResolvedValue([]);
});
import type { AuthPort } from "../src/features/auth/port.js";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const account = {
  userId: "11111111-1111-4111-8111-111111111111",
  displayName: "Learner",
  preferences: {
    theme: "system",
    readingSize: "normal",
    readingFont: "proportional",
    focus: false,
    revision: "0",
  },
  usage: { textBytes: 0, studyRecordCount: 0, enrollmentCount: 0 },
  isOwner: false,
};
function fixture() {
  let notify: (token: string | null) => void = () => {};
  const port: AuthPort = {
    subscribe: (cb) => {
      notify = cb;
      cb(null);
      return () => {};
    },
    signIn: vi.fn(),
    complete: vi.fn(),
    signOut: vi.fn(async () => {
      notify(null);
    }),
  };
  return { port, emit: (token: string | null) => notify(token) };
}
function Probe() {
  const auth = useAuth();
  return (
    <>
      <p>{auth.state.kind}</p>
      {auth.state.kind === "authenticated" && (
        <p>{auth.state.account.displayName}</p>
      )}
      <button onClick={() => void auth.signOut()}>Sign out</button>
    </>
  );
}
function mount(port: AuthPort) {
  const query = new QueryClient();
  render(
    <QueryClientProvider client={query}>
      <AuthProvider port={port}>
        <Probe />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return query;
}
it("allows only local course paths, preserving edition and section", () => {
  const path = "/courses/python/lessons/bucket?version=abc#example";
  expect(safeReturnPath(path)).toBe(path);
  for (const input of [
    "https://evil.test",
    "//evil.test",
    "/\\evil",
    "/%2f%2fevil",
    "/courses/%252f%252fevil",
    "/auth/callback",
    "javascript:alert(1)",
    "/courses\n/evil",
  ])
    expect(safeReturnPath(input)).toBe("/courses");
});
it("requires a verified account and clears private cache on logout", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(account))),
  );
  const f = fixture();
  const query = mount(f.port);
  expect(await screen.findByText("guest")).toBeTruthy();
  f.emit("token-a");
  expect(await screen.findByText("Learner")).toBeTruthy();
  query.setQueryData(["private", account.userId, "work"], { secret: "work" });
  query.setQueryData(["content", "courses"], { public: true });
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await screen.findByText("guest");
  expect(
    query.getQueryData(["private", account.userId, "work"]),
  ).toBeUndefined();
  expect(query.getQueryData(["content", "courses"])).toEqual({ public: true });
});
it("ignores stale account responses after a session change", async () => {
  let finish: (response: Response) => void = () => {};
  vi.stubGlobal(
    "fetch",
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    ),
  );
  const f = fixture();
  mount(f.port);
  f.emit("old");
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  f.emit(null);
  finish(new Response(JSON.stringify(account)));
  await screen.findByText("guest");
  expect(screen.queryByText("Learner")).toBeNull();
});
it("fails closed for denied and malformed account responses", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response("{}", { status: 403 }))
    .mockResolvedValueOnce(new Response("{}"));
  vi.stubGlobal("fetch", fetcher);
  const f = fixture();
  mount(f.port);
  f.emit("denied");
  await screen.findByText("forbidden");
  f.emit("malformed");
  await screen.findByText("unavailable");
  expect(screen.queryByText("Learner")).toBeNull();
});

it("keeps private state hidden when sign-out fails and supports retry", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(account))),
  );
  const f = fixture();
  f.port.signOut = vi
    .fn()
    .mockRejectedValueOnce(new Error("network"))
    .mockResolvedValueOnce(undefined);
  const query = mount(f.port);
  f.emit("token");
  await screen.findByText("Learner");
  query.setQueryData(["private", account.userId], "private");
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await screen.findByText("signout-error");
  expect(screen.queryByText("Learner")).toBeNull();
  expect(query.getQueryData(["private", account.userId])).toBeUndefined();
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await screen.findByText("guest");
});

it("binds private requests to the verified account and aborts stale responses", async () => {
  let privateInit: RequestInit | undefined;
  let finish: (value: Response) => void = () => {};
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string, init?: RequestInit) => {
      if (path === "/api/v1/me") return new Response(JSON.stringify(account));
      privateInit = init;
      return new Promise<Response>((resolve) => {
        finish = resolve;
      });
    }),
  );
  const f = fixture();
  let invoke: ReturnType<typeof useAuth>["request"] = async () => {
    throw Error("Not mounted");
  };
  function RequestProbe() {
    const auth = useAuth();
    invoke = auth.request;
    return <p>{auth.state.kind}</p>;
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider port={f.port}>
        <RequestProbe />
      </AuthProvider>
    </QueryClientProvider>,
  );
  f.emit("session-token");
  await screen.findByText("authenticated");
  await expect(
    invoke("other-account", "/api/v1/lessons/progress"),
  ).rejects.toThrow();
  await expect(invoke(account.userId, "https://other.test")).rejects.toThrow();
  const pending = invoke(account.userId, "/api/v1/lessons/progress");
  const rejected = expect(pending).rejects.toThrow();
  await waitFor(() => expect(privateInit).toBeDefined());
  expect(privateInit).toMatchObject({
    credentials: "omit",
    cache: "no-store",
    headers: { Authorization: "Bearer session-token" },
  });
  f.emit(null);
  await screen.findByText("guest");
  expect(privateInit?.signal?.aborted).toBe(true);
  finish(new Response("{}"));
  await rejected;
});

it("requires an explicit decision before signing out with drafts", async () => {
  vi.spyOn(noteDrafts, "list").mockRejectedValue(
    new Error("Storage unavailable"),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(account))),
  );
  const f = fixture();
  mount(f.port);
  f.emit("token");
  await screen.findByText("Learner");
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await screen.findByText("You have local drafts");
  expect(f.port.signOut).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Return to notes" }));
  expect(screen.queryByText("You have local drafts")).toBeNull();
});
