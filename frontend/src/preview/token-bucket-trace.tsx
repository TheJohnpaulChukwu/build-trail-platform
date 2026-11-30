import { useState } from "react";
import styles from "./preview.module.css";

const steps = [
  {
    x: 90,
    y: 214,
    text: "Five requests are allowed. The balance falls from 5 to 0.",
  },
  {
    x: 340,
    y: 196,
    text: "Only 0.5 token is available. Reject, keep the half token, and wait 1 more second.",
  },
  {
    x: 590,
    y: 179,
    text: "Refill adds another 0.5 token. Allow the request, spend 1 token, and return to 0.",
  },
] as const;

/** Inspects the lesson's fixed trace; it does not simulate a running limiter. */
export function TokenBucketTrace() {
  const [selected, setSelected] = useState<(typeof steps)[number]>(steps[0]);
  return (
    <div className={styles.trace}>
      <h3>A burst, then a steady refill.</h3>
      <p className={styles.traceMeta}>
        Capacity 5 · Refill 0.5 tokens/s · Cost 1 token
      </p>
      <div
        className={styles.graphScroll}
        tabIndex={0}
        role="region"
        aria-label="Token balance diagram, scroll horizontally on small screens"
      >
        <svg
          viewBox="0 0 680 270"
          role="img"
          aria-label="Token balance: five requests at zero seconds spend five tokens. Refilling reaches half a token at one second and one token at two seconds, then an allowed request spends it."
        >
          <g className={styles.grid}>
            <path d="M70 38H620M70 82H620M70 126H620M70 170H620M70 214H620M70 30V214H630" />
          </g>
          <g fontSize="14">
            <text x="36" y="44">
              5
            </text>
            <text x="36" y="220">
              0
            </text>
            <text x="68" y="244">
              0s
            </text>
            <text x="316" y="244">
              1s
            </text>
            <text x="586" y="244">
              2s
            </text>
            <text x="18" y="20">
              Tokens
            </text>
          </g>
          <path className={styles.balance} d="M90 38V214L340 196L590 179V214" />
          <circle className={styles.point} cx="90" cy="38" r="6" />
          {steps.map((step, i) => (
            <circle
              key={i}
              className={styles.point}
              data-point={i}
              data-selected={selected === step}
              cx={step.x}
              cy={step.y}
              r={selected === step ? 10 : 6}
            />
          ))}
          <g fontSize="16">
            <text x="112" y="60">
              5 requests spend 5 tokens
            </text>
            <text x="274" y="151">
              0.5: reject
            </text>
            <text x="497" y="130">
              1: allow
            </text>
          </g>
        </svg>
      </div>
      <div
        className={styles.traceControls}
        role="group"
        aria-label="Inspect trace"
      >
        {steps.map((step, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={selected === step}
            onClick={() => setSelected(step)}
          >
            At {i}s
          </button>
        ))}
      </div>
      <output aria-live="polite">{selected.text}</output>
      <p className={styles.traceMeta}>
        Inspect a fixed worked example. This is not a live limiter.
      </p>
    </div>
  );
}
