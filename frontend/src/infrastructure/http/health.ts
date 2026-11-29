import { z } from "zod";

const healthSchema = z.object({
  status: z.literal("ok"),
  release: z.string().min(1).max(100),
});

/** Probes API liveness only; this does not assert database or study-content readiness. */
export async function readHealth(signal: AbortSignal) {
  const response = await fetch("/api/v1/health", {
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    credentials: "omit",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("API unavailable");
  const body: unknown = await response.json();
  return healthSchema.parse(body);
}
