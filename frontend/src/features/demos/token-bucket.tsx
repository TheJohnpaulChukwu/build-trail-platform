import { useId, useState } from "react";
import {
  createBucket,
  presets,
  projectedTokens,
  transition,
  TOKEN_UNITS,
} from "./token-bucket-model.js";
import styles from "./token-bucket.module.css";
const display = (value: number) => Number(value.toFixed(3)).toString();
const delay = (value: number) =>
  value > 0 && value < 0.001 ? "<0.001" : display(value);
/** A local teaching experiment. Changing presets/configuration starts a new trace, never rewrites history. */
export function TokenBucketDemo({ preset }: { preset: "unit" | "weighted" }) {
  const titleId = useId();
  const [example, setExample] = useState<"unit" | "weighted" | "custom">(
    preset,
  );
  const [state, setState] = useState(() =>
    createBucket(presets[preset].capacity, presets[preset].rate),
  );
  const [selected, setSelected] = useState<number | null>(null);
  const [status, setStatus] = useState("Ready. Step through the example.");
  const [error, setError] = useState("");
  const [capacity, setCapacity] = useState("5");
  const [rate, setRate] = useState("0.5");
  const [cost, setCost] = useState("1");
  const [seconds, setSeconds] = useState("1");
  const [client, setClient] = useState<"A" | "B">("A");
  const record = selected === null ? undefined : state.records[selected];
  const finished =
    example !== "custom" &&
    state.records.length >= presets[example].events.length;
  const full = state.records.length >= 200;
  function reset(
    nextExample = example,
    nextCapacity = state.capacity,
    nextRate = state.rate,
  ) {
    const config =
      nextExample === "custom"
        ? { capacity: nextCapacity, rate: nextRate }
        : presets[nextExample];
    setState(createBucket(config.capacity, config.rate));
    setCapacity(String(config.capacity));
    setRate(String(config.rate));
    setCost("1");
    setSeconds("1");
    setClient("A");
    setSelected(null);
    setError("");
    setStatus(
      "Reset. History cleared; each client starts with a full bucket on its first request.",
    );
  }
  function run(event: unknown) {
    const result = transition(state, event);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setState(result.nextState);
    setSelected(result.nextState.records.length - 1);
    setError("");
    const r = result.record;
    setStatus(
      r.decision === "advance"
        ? `${display(r.timeMs / 1000)}s. ${r.explanation}`
        : `Event ${r.sequence}: client ${r.client}, ${r.decision}. ${display(r.after! / TOKEN_UNITS)} tokens remain.${r.decision === "reject" ? ` Retry in ${delay(r.retrySeconds)}s (HTTP Retry-After: ${Math.ceil(r.retrySeconds)}s).` : ""}`,
    );
  }
  return (
    <section className={styles.demo} aria-labelledby={titleId}>
      <h3 id={titleId}>Try a token bucket</h3>
      <p>
        Teaching demonstration — does not run your code. Nothing here is saved
        as course progress.
      </p>
      <label>
        Example
        <select
          value={example}
          onChange={(e) => {
            const value = e.target.value;
            if (value !== "unit" && value !== "weighted" && value !== "custom")
              return;
            setExample(value);
            reset(value, 5, 0.5);
          }}
        >
          <option value="unit">{presets.unit.label}</option>
          <option value="weighted">{presets.weighted.label}</option>
          <option value="custom">Try your own requests</option>
        </select>
      </label>
      <p>
        Changing the example or applying settings resets time and clears
        history.
      </p>
      <p>
        <strong>
          Capacity {state.capacity} tokens · refill {state.rate} tokens/second ·
          time {display(state.timeMs / 1000)}s
        </strong>
      </p>
      {example === "custom" && (
        <>
          <fieldset aria-describedby={error ? `${titleId}-error` : undefined}>
            <legend>Bucket settings</legend>
            <div className={styles.fields}>
              <label>
                Capacity (tokens)
                <input
                  type="number"
                  min="1"
                  max="100"
                  step="1"
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                />
              </label>
              <label>
                Refill (tokens/second)
                <input
                  type="number"
                  min="0.01"
                  max="100"
                  step="0.01"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                />
              </label>
            </div>
            <p>
              Capacity: 1–100 whole tokens. Refill: 0.01–100, at most two
              decimals.
            </p>
            <button
              type="button"
              onClick={() => {
                try {
                  createBucket(Number(capacity), Number(rate));
                  reset("custom", Number(capacity), Number(rate));
                } catch (cause) {
                  setError(
                    cause instanceof Error
                      ? cause.message
                      : "Invalid settings.",
                  );
                }
              }}
            >
              Apply settings and reset
            </button>
          </fieldset>
          <fieldset aria-describedby={error ? `${titleId}-error` : undefined}>
            <legend>Request and clock</legend>
            <div className={styles.fields}>
              <label>
                Client
                <select
                  value={client}
                  onChange={(e) =>
                    setClient(e.target.value === "B" ? "B" : "A")
                  }
                >
                  <option>A</option>
                  <option>B</option>
                </select>
              </label>
              <label>
                Request cost (tokens)
                <input
                  type="number"
                  min="1"
                  max={state.capacity}
                  step="1"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                />
              </label>
              <label>
                Advance (seconds)
                <input
                  type="number"
                  min="0"
                  max="600"
                  step="0.001"
                  value={seconds}
                  onChange={(e) => setSeconds(e.target.value)}
                />
              </label>
            </div>
            <p>
              Cost: whole tokens, 1–capacity. Advance: 0–600 seconds, at most
              three decimals.
            </p>
            <div className={styles.controls}>
              <button
                type="button"
                disabled={full}
                onClick={() =>
                  run({ kind: "request", client, cost: Number(cost) })
                }
              >
                Send request
              </button>
              <button
                type="button"
                disabled={full}
                onClick={() =>
                  seconds.trim()
                    ? run({ kind: "advance", seconds: Number(seconds) })
                    : setError("Enter seconds to advance.")
                }
              >
                Advance time
              </button>
            </div>
          </fieldset>
          <p>
            Projected balance for client {client}:{" "}
            {display(projectedTokens(state, client) / TOKEN_UNITS)} tokens.
            Committed balance:{" "}
            {state.clients[client]
              ? `${display(state.clients[client]!.tokens / TOKEN_UNITS)} tokens`
              : "no request yet"}
            . Advancing the clock commits no refill until the next request.
          </p>
        </>
      )}
      <div className={styles.controls}>
        {example !== "custom" && (
          <button
            type="button"
            disabled={finished}
            onClick={() => run(presets[example].events[state.records.length])}
          >
            Step
          </button>
        )}
        <button type="button" onClick={() => reset()}>
          Reset
        </button>
        {finished && (
          <span>
            Example complete. Reset to replay or try your own requests.
          </span>
        )}
      </div>
      <p role="status" aria-live="polite">
        {status}
      </p>
      {error && (
        <p role="alert" id={`${titleId}-error`}>
          {error}
        </p>
      )}
      {full && <p>200 events reached. Reset to continue.</p>}
      {record && (
        <div
          aria-label="Selected event diagram"
          role="group"
          className={styles.diagram}
        >
          <strong>
            Event {record.sequence} · {display(record.timeMs / 1000)}s ·{" "}
            {record.client ? `client ${record.client} · ` : ""}
            {record.decision}
          </strong>
          {record.before !== null && record.after !== null && (
            <>
              <p>Before: {display(record.before / TOKEN_UNITS)} tokens</p>
              <div className={styles.track} aria-hidden="true">
                <span
                  style={{
                    width: `${(record.before / (state.capacity * TOKEN_UNITS)) * 100}%`,
                  }}
                />
              </div>
              <p>After: {display(record.after / TOKEN_UNITS)} tokens</p>
              <div className={styles.track} aria-hidden="true">
                <span
                  style={{
                    width: `${(record.after / (state.capacity * TOKEN_UNITS)) * 100}%`,
                  }}
                />
              </div>
            </>
          )}
          <p>{record.explanation}</p>
          {record.decision === "reject" && (
            <p>
              Retry in {delay(record.retrySeconds)}s · HTTP Retry-After:{" "}
              {Math.ceil(record.retrySeconds)}s.
            </p>
          )}
        </div>
      )}
      <p>
        History: {state.records.length}/200 events. Select an event to highlight
        its matching state above. Display rounds to three decimals; admission
        uses exact scaled token units, not display rounding. Time limit: 86,400
        seconds.
      </p>
      <div
        className={styles.table}
        role="region"
        aria-label="Token bucket event history"
        tabIndex={0}
      >
        <table>
          <caption>Request and clock history</caption>
          <thead>
            <tr>
              <th scope="col">Event / time</th>
              <th scope="col">Client</th>
              <th scope="col">Operation</th>
              <th scope="col">Before</th>
              <th scope="col">Decision</th>
              <th scope="col">After</th>
            </tr>
          </thead>
          <tbody>
            {state.records.map((r, i) => (
              <tr key={r.sequence} data-selected={i === selected}>
                <th scope="row">
                  <button
                    type="button"
                    aria-pressed={i === selected}
                    aria-label={`View event ${r.sequence} at ${display(r.timeMs / 1000)}s`}
                    onClick={() => setSelected(i)}
                  >
                    {r.sequence} · {display(r.timeMs / 1000)}s
                  </button>
                </th>
                <td>{r.client ?? "—"}</td>
                <td>{r.operation}</td>
                <td>
                  {r.before === null ? "—" : display(r.before / TOKEN_UNITS)}
                </td>
                <td>{r.decision}</td>
                <td>
                  {r.after === null ? "—" : display(r.after / TOKEN_UNITS)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
