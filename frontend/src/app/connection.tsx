import { useQuery } from "@tanstack/react-query";
import { readHealth } from "../infrastructure/http/health.js";

/** Development-only wiring check, kept separate from learner-facing pages. */
export function Connection() {
  const health = useQuery({
    queryKey: ["api-health"],
    queryFn: ({ signal }) => readHealth(signal),
    retry: false,
    refetchOnWindowFocus: false,
  });
  return (
    <>
      <h1>Connection check</h1>
      <p>
        Development check of frontend-to-API communication. This does not check
        database readiness.
      </p>
      {health.isPending && <p role="status">Checking API…</p>}
      {health.isError && (
        <div role="alert">
          <p>Could not reach a valid API response.</p>
          <button type="button" onClick={() => void health.refetch()}>
            Retry connection
          </button>
        </div>
      )}
      {health.isSuccess && <p role="status">API reachable</p>}
    </>
  );
}
