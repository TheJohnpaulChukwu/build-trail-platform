import { expect, it } from "vitest";
import {
  createBucket,
  transition,
  type BucketState,
} from "../src/features/demos/token-bucket-model.js";
function apply(state: BucketState, event: unknown) {
  const result = transition(state, event);
  if (!result.ok) throw new Error(result.error);
  return result.nextState;
}
it("replays fractional refill, rejection, admission and capacity cap exactly", () => {
  let state = createBucket(5, 0.5);
  for (let i = 0; i < 5; i++)
    state = apply(state, { kind: "request", client: "A", cost: 1 });
  expect(state.clients.A?.tokens).toBe(0);
  state = apply(state, { kind: "advance", seconds: 1 });
  state = apply(state, { kind: "request", client: "A", cost: 1 });
  expect(state.records.at(-1)).toMatchObject({
    decision: "reject",
    after: 50000,
    retrySeconds: 1,
    timeMs: 1000,
  });
  state = apply(state, { kind: "advance", seconds: 1 });
  state = apply(state, { kind: "request", client: "A", cost: 1 });
  expect(state.clients.A).toEqual({ tokens: 0, updatedMs: 2000 });
  state = apply(state, { kind: "advance", seconds: 98 });
  state = apply(state, { kind: "request", client: "A", cost: 1 });
  expect(state.records.at(-1)).toMatchObject({
    before: 500000,
    after: 400000,
    decision: "allow",
  });
});
it("supports weighted costs, independent clients and stable same-time requests", () => {
  let state = createBucket(5, 1);
  for (const cost of [3, 3, 1])
    state = apply(state, { kind: "request", client: "A", cost });
  expect(state.records.map((r) => [r.decision, r.after])).toEqual([
    ["allow", 200000],
    ["reject", 200000],
    ["allow", 100000],
  ]);
  state = apply(state, { kind: "request", client: "B", cost: 5 });
  expect(state.clients.A?.tokens).toBe(100000);
  state = apply(state, { kind: "advance", seconds: 2 });
  state = apply(state, { kind: "request", client: "A", cost: 3 });
  expect(state.clients.A?.tokens).toBe(0);
});
it("rejects invalid inputs without changing any state or adding a client", () => {
  const state = createBucket(5, 0.5);
  for (const cost of [0, -1, true, 1.5, 6, NaN, Infinity]) {
    const result = transition(state, { kind: "request", client: "A", cost });
    expect(result).toMatchObject({ ok: false, nextState: state });
    expect(result.nextState).toBe(state);
  }
  for (const seconds of [-1, 601, 0.0001, NaN, "1"])
    expect(transition(state, { kind: "advance", seconds }).ok).toBe(false);
  for (const config of [
    [0, 1],
    [101, 1],
    [5, 0],
    [5, 0.001],
    [5, 101],
  ])
    expect(() => createBucket(config[0]!, config[1]!)).toThrow();
});
it("uses exact millisecond units and lazy refill", () => {
  let state = apply(createBucket(1, 2), {
    kind: "request",
    client: "A",
    cost: 1,
  });
  state = apply(state, { kind: "advance", seconds: 0.5 });
  expect(state.clients.A?.tokens).toBe(0);
  state = apply(state, { kind: "request", client: "A", cost: 1 });
  expect(state.records.at(-1)?.decision).toBe("allow");
  let small = apply(createBucket(5, 0.5), {
    kind: "request",
    client: "A",
    cost: 5,
  });
  // Keep each separate experiment within the 200-event trace bound.
  for (let i = 0; i < 1000; i++)
    small = apply(
      { ...small, records: [] },
      { kind: "advance", seconds: 0.001 },
    );
  small = apply(small, { kind: "request", client: "A", cost: 1 });
  expect(small.records.at(-1)?.before).toBe(50000);
});
it("bounds trace and absolute time and resets to a fresh state", () => {
  let state = createBucket(5, 1);
  for (let i = 0; i < 200; i++)
    state = apply(state, { kind: "request", client: "A", cost: 1 });
  expect(transition(state, { kind: "request", client: "A", cost: 1 }).ok).toBe(
    false,
  );
  expect(
    transition(
      { ...createBucket(5, 1), timeMs: 86400000 },
      { kind: "advance", seconds: 0.001 },
    ).ok,
  ).toBe(false);
  expect(createBucket(5, 1)).toMatchObject({
    timeMs: 0,
    clients: {},
    records: [],
  });
});
it("does not double-refill same-time rejections and keeps precision at the boundary", () => {
  let state = apply(createBucket(5, 0.5), {
    kind: "request",
    client: "A",
    cost: 5,
  });
  state = apply(state, { kind: "advance", seconds: 1 });
  for (let i = 0; i < 3; i++)
    state = apply(state, { kind: "request", client: "A", cost: 1 });
  expect(state.records.slice(-3).map((r) => r.after)).toEqual([
    50000, 50000, 50000,
  ]);
  let boundary = apply(createBucket(1, 0.01), {
    kind: "request",
    client: "A",
    cost: 1,
  });
  boundary = apply(boundary, { kind: "advance", seconds: 99.999 });
  boundary = apply(boundary, { kind: "request", client: "A", cost: 1 });
  expect(boundary.records.at(-1)).toMatchObject({
    decision: "reject",
    before: 99999,
    retrySeconds: 0.001,
  });
  boundary = apply(boundary, { kind: "advance", seconds: 0.001 });
  boundary = apply(boundary, { kind: "request", client: "A", cost: 1 });
  expect(boundary.records.at(-1)).toMatchObject({
    decision: "allow",
    after: 0,
  });
});
