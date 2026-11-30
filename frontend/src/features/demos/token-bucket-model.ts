export const TOKEN_UNITS = 100_000;
export type BucketRecord = {
  sequence: number;
  timeMs: number;
  client: "A" | "B" | null;
  operation: string;
  before: number | null;
  after: number | null;
  decision: "allow" | "reject" | "advance";
  retrySeconds: number;
  explanation: string;
};
export type BucketState = {
  capacity: number;
  rate: number;
  timeMs: number;
  clients: Partial<Record<"A" | "B", { tokens: number; updatedMs: number }>>;
  records: BucketRecord[];
};
function boundedDecimal(
  value: unknown,
  min: number,
  max: number,
  places: number,
): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max &&
    Number(value.toFixed(places)) === value
  );
}
/** Exact scaled units: 100,000/token and integer milliseconds; two rate decimals give integer refill/ms. */
export function createBucket(capacity: number, rate: number): BucketState {
  if (
    !boundedDecimal(capacity, 1, 100, 0) ||
    !boundedDecimal(rate, 0.01, 100, 2)
  )
    throw new Error(
      "Capacity must be 1–100 whole tokens; refill must be 0.01–100 tokens/second, at most 2 decimals.",
    );
  return { capacity, rate, timeMs: 0, clients: {}, records: [] };
}
export function projectedTokens(state: BucketState, client: "A" | "B"): number {
  const stored = state.clients[client];
  if (!stored) return state.capacity * TOKEN_UNITS;
  return Math.min(
    state.capacity * TOKEN_UNITS,
    stored.tokens +
      (state.timeMs - stored.updatedMs) * Math.round(state.rate * 100),
  );
}
/** Invalid events preserve object identity; advancing time does not commit a client's refill. */
export function transition(
  state: BucketState,
  event: unknown,
):
  | { ok: true; nextState: BucketState; record: BucketRecord }
  | { ok: false; nextState: BucketState; error: string } {
  const invalid = (error: string) => ({
    ok: false as const,
    nextState: state,
    error,
  });
  if (state.records.length >= 200)
    return invalid("200 events reached. Reset to continue.");
  if (!event || typeof event !== "object")
    return invalid("Choose a request or time advance.");
  const input = event as Record<string, unknown>;
  let record: BucketRecord;
  let nextState: BucketState;
  if (input.kind === "advance") {
    if (!boundedDecimal(input.seconds, 0, 600, 3))
      return invalid("Advance must be 0–600 seconds, at most 3 decimals.");
    const timeMs = state.timeMs + Math.round(input.seconds * 1000);
    if (timeMs > 86_400_000)
      return invalid(
        "Simulated time cannot exceed 86,400 seconds. Reset to continue.",
      );
    nextState = { ...state, timeMs };
    record = {
      sequence: state.records.length + 1,
      timeMs,
      client: null,
      operation: `Advance ${input.seconds}s`,
      before: null,
      after: null,
      decision: "advance",
      retrySeconds: 0,
      explanation:
        "Clock advanced. Refill is projected until the next request commits it.",
    };
  } else if (input.kind === "request") {
    if (input.client !== "A" && input.client !== "B")
      return invalid("Choose client A or B.");
    if (!boundedDecimal(input.cost, 1, state.capacity, 0))
      return invalid(
        "Impossible under current configuration: cost must be a whole token amount from 1 to capacity.",
      );
    const before = projectedTokens(state, input.client);
    const cost = input.cost * TOKEN_UNITS;
    const allowed = before >= cost;
    const after = allowed ? before - cost : before;
    const retrySeconds = allowed
      ? 0
      : (cost - before) / (Math.round(state.rate * 100) * 1000);
    nextState = {
      ...state,
      clients: {
        ...state.clients,
        [input.client]: { tokens: after, updatedMs: state.timeMs },
      },
    };
    record = {
      sequence: state.records.length + 1,
      timeMs: state.timeMs,
      client: input.client,
      operation: `Request ${input.cost} token${input.cost === 1 ? "" : "s"}`,
      before,
      after,
      decision: allowed ? "allow" : "reject",
      retrySeconds,
      explanation: allowed
        ? "Refill first, then spend the requested cost."
        : "Not enough tokens. Keep the refilled balance; rejection spends nothing.",
    };
  } else return invalid("Choose a request or time advance.");
  return {
    ok: true,
    nextState: { ...nextState, records: [...state.records, record] },
    record,
  };
}
export const presets = {
  unit: {
    label: "Lesson 11 · one-token requests",
    capacity: 5,
    rate: 0.5,
    events: [
      ...Array.from({ length: 6 }, () => ({
        kind: "request",
        client: "A",
        cost: 1,
      })),
      { kind: "advance", seconds: 1 },
      { kind: "request", client: "A", cost: 1 },
      { kind: "advance", seconds: 1 },
      { kind: "request", client: "A", cost: 1 },
      { kind: "advance", seconds: 98 },
      { kind: "request", client: "A", cost: 1 },
    ],
  },
  weighted: {
    label: "Lesson 12 · weighted requests",
    capacity: 5,
    rate: 1,
    events: [
      { kind: "request", client: "A", cost: 3 },
      { kind: "request", client: "A", cost: 3 },
      { kind: "request", client: "A", cost: 1 },
      { kind: "advance", seconds: 2 },
      { kind: "request", client: "A", cost: 3 },
    ],
  },
};
