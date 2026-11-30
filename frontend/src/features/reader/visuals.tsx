import { useId } from "react";
import type { Visual } from "../../../../shared/contracts/content/visuals.js";
import styles from "./visuals.module.css";
function Steps({ steps }: { steps: { label: string; detail: string }[] }) {
  return (
    <ol className={styles.steps}>
      {steps.map((s, i) => (
        <li key={i}>
          <span className={styles.number}>
            {String(i + 1).padStart(2, "0")}
          </span>
          <strong>{s.label}</strong>
          <p>{s.detail}</p>
        </li>
      ))}
    </ol>
  );
}
/** The diagram is visual-only; its explanation and equivalent table provide one accessible reading path. */
export function LessonVisual({ visual }: { visual: Visual }) {
  const id = useId();
  let columns: string[];
  let rows: string[][];
  switch (visual.rendererId) {
    case "state-trace":
      columns = [
        "Event",
        `Before (${visual.data.unit})`,
        `After (${visual.data.unit})`,
        "Decision",
        "Explanation",
      ];
      rows = visual.data.steps.map((s) => [
        s.label,
        String(s.before),
        String(s.after),
        s.decision,
        s.note,
      ]);
      break;
    case "process-flow":
      columns = ["Step", "Explanation"];
      rows = visual.data.steps.map((s, i) => [
        `${i + 1}. ${s.label}`,
        s.detail,
      ]);
      break;
    case "comparison":
      columns = ["Scenario", "Step", "Explanation"];
      rows = visual.data.lanes.flatMap((l) =>
        l.steps.map((s, i) => [l.label, `${i + 1}. ${s.label}`, s.detail]),
      );
      break;
    case "state-ledger":
      columns = visual.data.columns;
      rows = visual.data.rows;
      break;
  }
  return (
    <figure className={styles.figure} aria-labelledby={id}>
      <figcaption id={id}>{visual.caption}</figcaption>
      <p className={styles.source}>
        Illustrated example · {visual.sourceExample}
      </p>
      {visual.rendererId !== "state-ledger" && (
        <div aria-hidden="true" className={styles.diagram}>
          {visual.rendererId === "process-flow" && (
            <Steps steps={visual.data.steps} />
          )}
          {visual.rendererId === "comparison" && (
            <div className={styles.lanes}>
              {visual.data.lanes.map((lane, i) => (
                <div key={i} className={styles.lane}>
                  <strong className={styles.laneTitle}>{lane.label}</strong>
                  <Steps steps={lane.steps} />
                </div>
              ))}
            </div>
          )}
          {visual.rendererId === "state-trace" && (
            <>
              <p className={styles.scale}>
                Before → after · scale 0–{visual.data.maximum}{" "}
                {visual.data.unit}
              </p>
              <ol className={styles.trace}>
                {visual.data.steps.map((step, i) => (
                  <li key={i}>
                    <div className={styles.event}>
                      <strong>{step.label}</strong>
                      <span data-decision={step.decision}>{step.decision}</span>
                    </div>
                    <div className={styles.bars}>
                      <div>
                        <span>Before {step.before}</span>
                        <div className={styles.track}>
                          <span
                            data-bar="before"
                            style={{
                              width: `${(step.before / visual.data.maximum) * 100}%`,
                            }}
                          />
                        </div>
                      </div>
                      <div>
                        <span>After {step.after}</span>
                        <div className={styles.track}>
                          <span
                            data-bar="after"
                            style={{
                              width: `${(step.after / visual.data.maximum) * 100}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                    <p>{step.note}</p>
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      )}
      <details open={visual.rendererId === "state-ledger"}>
        <summary>Text alternative and values</summary>
        <p>{visual.alternative}</p>
        <div
          className={styles.table}
          role="region"
          aria-label="Illustration data"
          tabIndex={0}
        >
          <table>
            <caption>Values for this example</caption>
            <thead>
              <tr>
                {columns.map((c, i) => (
                  <th scope="col" key={i}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
