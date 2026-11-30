import { Link, useLocation } from "react-router-dom";
import { useAuth } from "./context.js";
import { safeReturnPath } from "./return-path.js";
import styles from "./auth.module.css";
export function AccountControl() {
  const auth = useAuth();
  const location = useLocation();
  const destination = safeReturnPath(
    location.pathname + location.search + location.hash,
  );
  return (
    <div className={styles.account}>
      {auth.state.kind === "authenticated" && (
        <span>{auth.state.account.displayName ?? "Your account"}</span>
      )}
      {auth.state.kind === "loading" ? (
        <span role="status">Checking session…</span>
      ) : null}
      {auth.state.kind === "signing-out" ? (
        <span role="status">Signing out…</span>
      ) : null}
      {auth.state.kind === "signout-error" && (
        <span role="alert">Sign-out failed. Please retry.</span>
      )}
      {["authenticated", "forbidden", "unavailable", "signout-error"].includes(
        auth.state.kind,
      ) && auth.port ? (
        <button type="button" onClick={() => void auth.signOut()}>
          {auth.state.kind === "signout-error" ? "Retry sign out" : "Sign out"}
        </button>
      ) : null}
      {["guest", "unconfigured", "unavailable", "forbidden"].includes(
        auth.state.kind,
      ) && (
        <Link to={`/login?returnTo=${encodeURIComponent(destination)}`}>
          Sign in
        </Link>
      )}
    </div>
  );
}
