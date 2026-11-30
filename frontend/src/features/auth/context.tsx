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
  const [retry, setRetry] = useState(0);
  const request = useRef<AbortController | null>(null);
  const signingOut = useRef(false);
  const token = useRef<string | null>(null);
  const verifiedAccount = useRef<string | null>(null);
  const sessionRequests = useRef(new AbortController());
  const authenticatedRequest = useCallback<SessionRequest>(
    async (accountId, path, init = {}) => {
      if (
        !token.current ||
        verifiedAccount.current !== accountId ||
        signingOut.current ||
        !path.startsWith("/api/v1/lessons/")
      )
        throw new Error("Sign in required");
      const scope = sessionRequests.current;
      const response = await fetch(path, {
        ...init,
        headers: {
          ...Object.fromEntries(new Headers(init.headers)),
          Authorization: `Bearer ${token.current}`,
        },
        credentials: "omit",
        cache: "no-store",
        signal: AbortSignal.any([
          scope.signal,
          AbortSignal.timeout(5000),
          ...(init.signal ? [init.signal] : []),
        ]),
      });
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
  async function signOut() {
    if (!port || signingOut.current) return;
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
      {children}
    </AuthContext>
  );
}
