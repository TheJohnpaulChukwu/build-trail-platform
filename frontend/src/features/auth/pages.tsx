import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "./context.js";
import { safeReturnPath } from "./return-path.js";
import type { LoginProvider } from "./port.js";
import styles from "./auth.module.css";
const returnKey = "buildtrail.auth.return";
export function LoginPage() {
  const auth = useAuth();
  const location = useLocation();
  const destination = safeReturnPath(
    new URLSearchParams(location.search).get("returnTo"),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function signIn(provider: LoginProvider) {
    if (!auth.port || pending) return;
    setPending(true);
    setError("");
    try {
      sessionStorage.setItem(returnKey, destination);
      await auth.port.signIn(provider);
    } catch {
      setError(
        "Sign-in could not start. Please try again. This provider may not be enabled yet.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <section className={styles.page}>
      <title>Sign in · BuildTrail</title>
      <h1>Sign in to BuildTrail</h1>
      <p>
        You can read every public lesson without an account. Sign in to use your
        BuildTrail account.
      </p>
      <p>
        Read our <Link to="/privacy">privacy notice</Link> to learn how sign-in
        and saved progress use your information.
      </p>
      {auth.state.kind === "authenticated" ? (
        <>
          <p role="status">
            Signed in
            {auth.state.account.displayName
              ? ` as ${auth.state.account.displayName}`
              : ""}
            .
          </p>
          <Link to={destination}>Continue reading</Link>
        </>
      ) : (
        <>
          {auth.state.kind === "unconfigured" && (
            <p role="status">
              Sign-in is not configured on this installation yet. You can
              continue reading.
            </p>
          )}
          {auth.state.kind === "loading" && (
            <p role="status">Checking your session…</p>
          )}
          {auth.state.kind === "forbidden" && (
            <p role="alert">
              This account cannot access BuildTrail. Sign out to use a different
              account.
            </p>
          )}
          {auth.state.kind === "unavailable" && (
            <div role="alert">
              <p>
                We could not verify your account. Your access has not been
                confirmed.
              </p>
              <button onClick={auth.retry}>Retry account check</button>
            </div>
          )}
          {auth.state.kind === "guest" && (
            <div className={styles.actions}>
              <button disabled={pending} onClick={() => void signIn("google")}>
                Continue with Google
              </button>
              <button disabled={pending} onClick={() => void signIn("github")}>
                Continue with GitHub
              </button>
            </div>
          )}
          {pending && <p role="status">Opening secure sign-in…</p>}
          {error && <p role="alert">{error}</p>}
          <Link to={destination}>Continue without signing in</Link>
        </>
      )}
    </section>
  );
}
export function AuthCallbackPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useState(() => new URLSearchParams(location.search));
  const [failed, setFailed] = useState(false);
  const [retryDestination] = useState(() => {
    try {
      return safeReturnPath(sessionStorage.getItem(returnKey));
    } catch {
      return "/courses";
    }
  });
  const completion = useRef<Promise<void> | null>(null);
  useEffect(() => {
    // Remove the one-use code from history before processing it or showing errors.
    navigate("/auth/callback", { replace: true });
    if (!auth.port) return;
    let active = true;
    const code = params.get("code");
    const flowId = params.get("sb_flow_id");
    if (
      params.has("error") ||
      !code ||
      code.length > 4096 ||
      (flowId && !/^[a-zA-Z0-9_-]{1,128}$/.test(flowId))
    ) {
      setFailed(true);
      return;
    }
    completion.current ??= auth.port.complete(code, flowId ?? undefined);
    void completion.current
      .then(() => {
        if (!active) return;
        let destination = "/courses";
        try {
          destination = safeReturnPath(sessionStorage.getItem(returnKey));
          sessionStorage.removeItem(returnKey);
        } catch {
          /* Safe public fallback if storage is unavailable. */
        }
        navigate(destination, { replace: true });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [auth.port, params, navigate]);
  return (
    <section className={styles.page}>
      <title>Completing sign-in · BuildTrail</title>
      <h1>Completing sign-in</h1>
      {failed ||
      auth.state.kind === "unconfigured" ||
      auth.state.kind === "unavailable" ? (
        <>
          <p role="alert">
            Sign-in could not be completed. The link may have expired, been
            cancelled or opened in a different browser.
          </p>
          <Link to={"/login?returnTo=" + encodeURIComponent(retryDestination)}>
            Try signing in again
          </Link>
          <Link to="/courses">Browse courses</Link>
        </>
      ) : (
        <p role="status">Completing secure sign-in…</p>
      )}
    </section>
  );
}
