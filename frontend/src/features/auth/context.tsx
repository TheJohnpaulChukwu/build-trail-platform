import {
  stopNotes,
  pendingNotes,
  exportNotes,
  discardNotes,
} from "../study/note-registry.js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { AccountContext } from "../../../../shared/contracts/identity.js";
import {
  AccountReadError,
  readAccount,
} from "../../infrastructure/http/account.js";
import { browserAuthConfig } from "../../infrastructure/auth/browser-config.js";
import type { AuthPort, SessionRequest } from "./port.js";
export type AuthState =
  | { kind: "authenticated"; account: AccountContext }
  | {
      kind:
        | "loading"
        | "guest"
        | "forbidden"
        | "unavailable"
        | "unconfigured"
        | "signing-out"
        | "signout-error";
    };
export type { SessionRequest } from "./port.js";
type AuthContextValue = {
  request: SessionRequest;
  state: AuthState;
  port: AuthPort | null;
  retry(): void;
  signOut(): Promise<void>;
};
const AuthContext = createContext<AuthContextValue>({
  state: { kind: "unconfigured" },
  port: null,
  request: async () => {
    throw new Error("Sign in required");
  },
  retry() {},
  async signOut() {},
});
export const useAuth = () => useContext(AuthContext);
let defaultPort: Promise<AuthPort> | undefined;
function loadPort() {
  const config = browserAuthConfig;
  if (!config) return Promise.resolve(null);
  defaultPort ??= import("../../infrastructure/auth/supabase.js")
    .then((module) => module.createBrowserAuth(config))
    .catch((error) => {
      defaultPort = undefined;
      throw error;
    });
  return defaultPort;
}
/** Clear private state immediately on session changes; stale account reads can never install a previous identity. */
export function AuthProvider({
  children,
  port: supplied,
}: {
  children: ReactNode;
  port?: AuthPort;
}) {
  const queryClient = useQueryClient();
  const [port, setPort] = useState<AuthPort | null>(supplied ?? null);
  const [state, setState] = useState<AuthState>({
    kind: supplied || browserAuthConfig ? "loading" : "unconfigured",
  });
  const [pendingLogout, setPendingLogout] = useState<string | null>(null);
  const [logoutError, setLogoutError] = useState("");
  const [retry, setRetry] = useState(0);
  const request = useRef<AbortController | null>(null);
  const signingOut = useRef(false);
  const token = useRef<string | null>(null);
  const verifiedAccount = useRef<string | null>(null);
  const sessionRequests = useRef(new AbortController());
  const authenticatedRequest = useCallback<SessionRequest>(
    async (accountId, path, init = {}) => {
      const rpc = [
        "/rpc/save_note",
        "/rpc/save_reflection",
        "/rpc/save_evidence",
        "/rpc/save_preferences",
        "/rpc/touch_resume",
        "/rpc/save_navigation",
      ].includes(path);
      if (
        !token.current ||
        verifiedAccount.current !== accountId ||
        signingOut.current ||
        (!path.startsWith("/api/v1/lessons/") &&
          path !== "/api/v1/me" &&
          !rpc) ||
        (rpc && !browserAuthConfig)
      )
        throw new Error("Sign in required");
      const scope = sessionRequests.current;
      const response = await fetch(
        rpc ? `${browserAuthConfig!.url}/rest/v1${path}` : path,
        {
          ...init,
          headers: {
            ...Object.fromEntries(new Headers(init.headers)),
            Authorization: `Bearer ${token.current}`,
            ...(rpc ? { apikey: browserAuthConfig!.key } : {}),
          },
          credentials: "omit",
          cache: "no-store",
          signal: AbortSignal.any([
            scope.signal,
            AbortSignal.timeout(5000),
            ...(init.signal ? [init.signal] : []),
          ]),
        },
      );
      scope.signal.throwIfAborted();
      if (response.status === 401 || response.status === 403) {
        verifiedAccount.current = null;
        scope.abort();
        void queryClient.cancelQueries({
          predicate: (q) => q.queryKey[0] === "private",
        });
        queryClient.removeQueries({
          predicate: (q) => q.queryKey[0] === "private",
        });
        setState({ kind: response.status === 401 ? "guest" : "forbidden" });
      }
      return response;
    },
    [queryClient],
  );
  function clearPrivate() {
    void stopNotes();
    setPendingLogout(null);
    void queryClient.cancelQueries({
      predicate: (q) => q.queryKey[0] === "private",
    });
    queryClient.removeQueries({
      predicate: (q) => q.queryKey[0] === "private",
    });
  }
  useEffect(() => {
    let active = true;
    if (!supplied)
      void loadPort()
        .then((value) => {
          if (active) setPort(value);
        })
        .catch(() => {
          if (active) setState({ kind: "unavailable" });
        });
    return () => {
      active = false;
    };
  }, [supplied, retry]);
  useEffect(() => {
    if (!port) return;
    let active = true;
    const verify = (next: string | null, failed = false) => {
      request.current?.abort();
      verifiedAccount.current = null;
      sessionRequests.current.abort();
      sessionRequests.current = new AbortController();
      clearPrivate();
      token.current = next;
      if (signingOut.current) return;
      if (failed) {
        setState({ kind: "unavailable" });
        return;
      }
      if (!next) {
        setState({ kind: "guest" });
        return;
      }
      const controller = new AbortController();
      request.current = controller;
      setState({ kind: "loading" });
      void readAccount(next, controller.signal)
        .then((account) => {
          if (active && !controller.signal.aborted) {
            verifiedAccount.current = account.userId;
            setState({ kind: "authenticated", account });
          }
        })
        .catch((error) => {
          if (active && !controller.signal.aborted)
            setState({
              kind:
                error instanceof AccountReadError ? error.kind : "unavailable",
            });
        });
    };
    const unsubscribe = port.subscribe(verify);
    if (retry) verify(token.current);
    return () => {
      active = false;
      request.current?.abort();
      verifiedAccount.current = null;
      sessionRequests.current.abort();
      unsubscribe();
    };
    // queryClient is stable; verification deliberately restarts on explicit Retry.
  }, [port, retry, queryClient]);
  async function signOut(discard = false) {
    if (!port || signingOut.current) return;
    const accountId = verifiedAccount.current;
    if (accountId && !discard) {
      try {
        const pending = await pendingNotes(accountId);
        if (verifiedAccount.current !== accountId) return;
        if (pending) {
          setPendingLogout(accountId);
          return;
        }
      } catch {
        if (verifiedAccount.current !== accountId) return;
        setPendingLogout(accountId);
        setLogoutError(
          "Could not inspect local drafts. Download any open notes before signing out.",
        );
        return;
      }
      if (verifiedAccount.current !== accountId) return;
    }
    if (discard && pendingLogout) {
      if (verifiedAccount.current !== pendingLogout) {
        setPendingLogout(null);
        return;
      }
      try {
        await discardNotes(pendingLogout);
      } catch {
        setLogoutError(
          "Could not clear browser drafts. Restore storage access before signing out.",
        );
        return;
      }
    }
    setPendingLogout(null);
    signingOut.current = true;
    verifiedAccount.current = null;
    sessionRequests.current.abort();
    request.current?.abort();
    clearPrivate();
    setState({ kind: "signing-out" });
    try {
      await port.signOut();
      token.current = null;
      setState({ kind: "guest" });
    } catch {
      setState({ kind: "signout-error" });
    } finally {
      signingOut.current = false;
    }
  }
  return (
    <AuthContext
      value={{
        state,
        port,
        request: authenticatedRequest,
        retry: () => setRetry((value) => value + 1),
        signOut,
      }}
    >
      {pendingLogout && (
        <section role="alert" aria-label="Unsaved notes before sign out">
          <h2>You have local drafts</h2>
          <p>
            Return to your notes to save or retry, or download your drafts
            before explicitly discarding them.
          </p>
          {logoutError && <p role="alert">{logoutError}</p>}
          <button
            onClick={() => {
              setPendingLogout(null);
              setLogoutError("");
            }}
          >
            Return to notes
          </button>
          <button
            onClick={() =>
              void exportNotes(pendingLogout).catch(() =>
                setLogoutError(
                  "Draft download failed. Download a local copy from each open note editor.",
                ),
              )
            }
          >
            Download drafts
          </button>
          <button onClick={() => void signOut(true)}>
            Discard drafts and sign out
          </button>
        </section>
      )}
      {children}
    </AuthContext>
  );
}
