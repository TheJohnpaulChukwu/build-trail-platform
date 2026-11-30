import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  PreferenceSession,
  PreferenceSave,
  useReadingPreferences,
} from "../src/features/settings/preferences.js";
import type { AccountContext } from "../../shared/contracts/identity.js";
afterEach(cleanup);
const id = "11111111-1111-4111-8111-111111111111";
const account = {
  usage: { textBytes: 0, studyRecordCount: 0, enrollmentCount: 0 },
  isOwner: false,
  userId: id,
  displayName: "Reader",
  preferences: {
    theme: "light",
    readingSize: "normal",
    readingFont: "proportional",
    focus: false,
    revision: "0",
  },
} as AccountContext;
function Controls() {
  const prefs = useReadingPreferences()!;
  return (
    <>
      <button
        disabled={prefs.disabled}
        onClick={() => prefs.edit({ readingSize: "large" })}
      >
        Larger
      </button>
      <span>{prefs.values.readingSize}</span>
      <PreferenceSave />
    </>
  );
}
it.each(["ok", "retry", "conflict"])(
  "saves preferences with safe %s handling",
  async (mode) => {
    let current = account,
      failed = false;
    const commands: unknown[] = [];
    const request = vi.fn(
      async (_id: string, _path: string, init?: RequestInit) => {
        if (!init?.method) return new Response(JSON.stringify(current));
        const { command } = JSON.parse(String(init.body));
        commands.push(command);
        if (mode === "conflict")
          return new Response(
            JSON.stringify({
              ok: false,
              error: { code: "CONFLICT", message: "Changed", requestId: id },
            }),
          );
        if (mode === "retry" && !failed) {
          failed = true;
          throw Error("offline");
        }
        current = {
          ...account,
          preferences: {
            ...account.preferences,
            ...command.patch,
            revision: "1",
          },
        };
        return new Response(
          JSON.stringify({
            ok: true,
            mutationId: command.mutationId,
            requestId: id,
            replayed: false,
            data: { ...current.preferences, updatedAt: "2026-11-29T12:00:00Z" },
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
        <PreferenceSession account={account} request={request}>
          <Controls />
        </PreferenceSession>
      </QueryClientProvider>,
    );
    await screen.findByText("Reading settings saved.");
    fireEvent.click(screen.getByText("Larger"));
    fireEvent.click(screen.getByText("Save reading settings"));
    if (mode === "conflict") {
      await screen.findByText(/changed elsewhere/);
      expect((screen.getByText("Larger") as HTMLButtonElement).disabled).toBe(
        true,
      );
      fireEvent.click(screen.getByText("Reload saved settings"));
      await screen.findByText("Reading settings saved.");
      expect(screen.getByText("normal")).toBeTruthy();
    } else {
      if (mode === "retry") {
        fireEvent.click(await screen.findByText("Retry settings save"));
        await waitFor(() => expect(commands).toHaveLength(2));
        expect(commands[1]).toEqual(commands[0]);
      }
      await screen.findByText("Reading settings saved.");
      expect(screen.getByText("large")).toBeTruthy();
    }
    expect(commands[0]).toMatchObject({
      expectedRevision: "0",
      patch: { readingSize: "large" },
    });
  },
);
