import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { AuthProvider } from "../src/features/auth/context.js";
import { LoginPage, AuthCallbackPage } from "../src/features/auth/pages.js";
import { authConfig } from "../src/infrastructure/auth/config.js";
import type { AuthPort } from "../src/features/auth/port.js";
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});
function setup(path: string, supplied?: Partial<AuthPort>) {
  const port: AuthPort = {
    subscribe: (cb) => {
      cb(null);
      return () => {};
    },
    signIn: vi.fn(async () => {}),
    complete: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    ...supplied,
  };
  const router = createMemoryRouter(
    [
      { path: "/login", element: <LoginPage /> },
      { path: "/auth/callback", element: <AuthCallbackPage /> },
      { path: "/courses/*", element: <h1>Public lesson</h1> },
    ],
    { initialEntries: [path] },
  );
  render(
    <StrictMode>
      <QueryClientProvider client={new QueryClient()}>
        <AuthProvider port={port}>
          <RouterProvider router={router} />
        </AuthProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
  return { port, router };
}
it("preserves the edition and section before beginning provider login", async () => {
  const destination = "/courses/python/lessons/bucket?version=abc#example";
  const { port } = setup("/login?returnTo=" + encodeURIComponent(destination));
  fireEvent.click(
    await screen.findByRole("button", { name: "Continue with GitHub" }),
  );
  await waitFor(() => expect(port.signIn).toHaveBeenCalledWith("github"));
  expect(sessionStorage.getItem("buildtrail.auth.return")).toBe(destination);
});
it("exchanges once under StrictMode, scrubs the callback and returns safely", async () => {
  sessionStorage.setItem(
    "buildtrail.auth.return",
    "/courses/python?version=abc#example",
  );
  const { port, router } = setup(
    "/auth/callback?code=one-use&sb_flow_id=flow-1",
  );
  await screen.findByRole("heading", { name: "Public lesson" });
  expect(port.complete).toHaveBeenCalledTimes(1);
  expect(port.complete).toHaveBeenCalledWith("one-use", "flow-1");
  expect(router.state.location.search).toBe("?version=abc");
  expect(router.state.location.hash).toBe("#example");
  expect(sessionStorage.getItem("buildtrail.auth.return")).toBeNull();
});
it("does not exchange denied/missing codes or echo provider error content", async () => {
  const { port, router } = setup(
    "/auth/callback?error=denied&error_description=private-provider-message",
  );
  await screen.findByRole("alert");
  expect(port.complete).not.toHaveBeenCalled();
  expect(router.state.location.search).toBe("");
  expect(screen.queryByText("private-provider-message")).toBeNull();
});
it("offers recovery for an expired callback", async () => {
  setup("/auth/callback?code=expired", {
    complete: vi.fn(async () => {
      throw Error("private-sdk-details");
    }),
  });
  await screen.findByRole("alert");
  expect(
    screen.getByRole("link", { name: "Try signing in again" }),
  ).toBeTruthy();
  expect(screen.queryByText("private-sdk-details")).toBeNull();
});
it("refuses unsafe configuration and administrative keys", () => {
  expect(
    authConfig("https://project.supabase.co", "sb_publishable_public"),
  ).toEqual({
    url: "https://project.supabase.co",
    key: "sb_publishable_public",
  });
  for (const url of [
    "http://remote.test",
    "https://user:pass@project.test",
    "https://project.test/private",
    "https://project.test?key=x",
  ])
    expect(authConfig(url, "sb_publishable_public")).toBeNull();
  expect(authConfig("https://project.test", "sb_secret_private")).toBeNull();
  const key = "a." + btoa(JSON.stringify({ role: "service_role" })) + ".c";
  expect(authConfig("https://project.test", key)).toBeNull();
});

it("keeps the intended lesson when retrying a cancelled sign-in", async () => {
  const destination = "/courses/python/lessons/bucket?version=abc#example";
  sessionStorage.setItem("buildtrail.auth.return", destination);
  const { port } = setup("/auth/callback?error=access_denied");
  fireEvent.click(
    await screen.findByRole("link", { name: "Try signing in again" }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Continue with GitHub" }),
  );
  await waitFor(() => expect(port.signIn).toHaveBeenCalledWith("github"));
  expect(sessionStorage.getItem("buildtrail.auth.return")).toBe(destination);
});
