import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth, type SessionRequest } from "../auth/context.js";
import type { AccountContext } from "../../../../shared/contracts/identity.js";
import type { SavePreferencesCommand } from "../../../../shared/contracts/account-settings.js";
import {
  readPreferences,
  writePreferences,
} from "../../infrastructure/http/settings.js";
import { ProgressError } from "../../infrastructure/http/progress.js";
import { readTheme, saveTheme } from "../../app/appearance.js";
type Values = Omit<AccountContext["preferences"], "revision">;
type Context = {
  values: Values;
  edit(patch: Partial<Values>): void;
  save(): Promise<void>;
  reload(): Promise<void>;
  dirty: boolean;
  busy: boolean;
  disabled: boolean;
  message: string;
  error: ProgressError | null;
  retryAt: number;
  account: boolean;
};
const PreferencesContext = createContext<Context | null>(null);
export const useReadingPreferences = () => useContext(PreferencesContext);
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const account =
    auth.state.kind === "authenticated" ? auth.state.account : null;
  return (
    <PreferenceSession
      key={account?.userId ?? "guest"}
      account={account}
      request={auth.request}
    >
      {children}
    </PreferenceSession>
  );
}
export function PreferenceSession({
  account,
  request,
  children,
}: {
  account: AccountContext | null;
  request: SessionRequest;
  children: ReactNode;
}) {
  const [values, setValues] = useState<Values>(
    () =>
      account?.preferences ?? {
        theme: readTheme(),
        readingSize: "normal",
        readingFont: "proportional",
        focus: false,
      },
  );
  const [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<ProgressError | null>(null),
    [retryAt, setRetryAt] = useState(0);
  const flight = useRef<AbortController | null>(null),
    pending = useRef<SavePreferencesCommand | null>(null);
  const query = useQuery({
    queryKey: ["private", "/api/v1", account?.userId, "preferences"],
    enabled: !!account,
    queryFn: ({ signal }) => readPreferences(request, account!.userId, signal),
    retry: false,
  });
  const installed = useRef<string | null>(null);
  useEffect(() => {
    if (!query.data) return;
    if (dirty && installed.current !== query.data.revision) {
      setError(new ProgressError("CONFLICT"));
      return;
    }
    if (!dirty) {
      setValues(query.data);
      installed.current = query.data.revision;
    }
  }, [query.data, dirty]);
  useEffect(
    () => () => {
      flight.current?.abort();
    },
    [],
  );
  useEffect(() => {
    const media =
      typeof matchMedia === "function"
        ? matchMedia("(prefers-color-scheme: dark)")
        : null;
    const apply = () =>
      saveTheme(
        values.theme === "system"
          ? media?.matches
            ? "dark"
            : "light"
          : values.theme,
      );
    apply();
    if (values.theme === "system") media?.addEventListener("change", apply);
    return () => media?.removeEventListener("change", apply);
  }, [values.theme]);
  async function save() {
    if (!account || !query.data || flight.current || Date.now() < retryAt)
      return;
    const controller = new AbortController();
    flight.current = controller;
    setBusy(true);
    setError(null);
    pending.current ??= {
      schemaVersion: 1,
      mutationId: crypto.randomUUID(),
      expectedRevision: query.data.revision,
      patch: {
        theme: values.theme,
        readingSize: values.readingSize,
        readingFont: values.readingFont,
        focus: values.focus,
      },
    };
    try {
      await writePreferences(
        request,
        account.userId,
        pending.current,
        controller.signal,
      );
      const current = await query.refetch();
      if (controller.signal.aborted) return;
      if (!current.isSuccess) throw new ProgressError("RETRYABLE_FAILURE");
      pending.current = null;
      installed.current = current.data.revision;
      setValues(current.data);
      setDirty(false);
      setError(null);
      setRetryAt(0);
    } catch (cause) {
      if (!controller.signal.aborted) {
        const failure =
          cause instanceof ProgressError
            ? cause
            : new ProgressError("RETRYABLE_FAILURE");
        setError(failure);
        setRetryAt(Date.now() + failure.retryAfterSeconds * 1000);
      }
    } finally {
      if (flight.current === controller) flight.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  async function reload() {
    const result = await query.refetch();
    if (result.isSuccess) {
      pending.current = null;
      installed.current = result.data.revision;
      setValues(result.data);
      setDirty(false);
      setError(null);
      setRetryAt(0);
    }
  }
  const disabled =
    !!account && (busy || query.isPending || query.isError || !!error);
  const message = !account
    ? "Reading settings apply on this device. Sign in to save them to your account."
    : query.isError
      ? "Saved reading settings could not be loaded."
      : query.isPending
        ? "Loading reading settings…"
        : error?.code === "CONFLICT"
          ? "Reading settings changed elsewhere. Reload saved settings, then choose your changes again."
          : error
            ? "Settings save was not confirmed. Your selected settings remain visible."
            : busy
              ? "Saving reading settings…"
              : dirty
                ? "Reading settings have unsaved changes."
                : "Reading settings saved.";
  return (
    <PreferencesContext
      value={{
        values,
        edit: (patch) => {
          if (disabled) return;
          setValues((current) => ({ ...current, ...patch }));
          setDirty(!!account);
        },
        save,
        reload,
        dirty,
        busy,
        disabled,
        message,
        error,
        retryAt,
        account: !!account,
      }}
    >
      {children}
    </PreferencesContext>
  );
}
export function PreferenceSave() {
  const context = useReadingPreferences();
  const [, tick] = useState(0);
  useEffect(() => {
    if (!context?.retryAt) return;
    const timer = setTimeout(
      () => tick((n) => n + 1),
      Math.max(0, context.retryAt - Date.now()) + 1,
    );
    return () => clearTimeout(timer);
  }, [context?.retryAt]);
  if (!context) return null;
  const retryable =
    context.error &&
    ["RETRYABLE_FAILURE", "RATE_LIMITED"].includes(context.error.code);
  return (
    <div>
      <p role="status">{context.message}</p>
      {context.account && (
        <>
          <button
            disabled={
              context.busy ||
              (!context.dirty && !retryable) ||
              Date.now() < context.retryAt ||
              (!!context.error && !retryable)
            }
            onClick={() => void context.save()}
          >
            {retryable ? "Retry settings save" : "Save reading settings"}
          </button>
          {context.disabled && !context.busy && (
            <button onClick={() => void context.reload()}>
              Reload saved settings
            </button>
          )}
        </>
      )}
    </div>
  );
}
