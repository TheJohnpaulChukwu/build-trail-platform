import { Fragment, useEffect, useRef, useState } from "react";
import { excerpt, lessons, type PreviewLesson } from "./lessons.js";
import { TokenBucketTrace } from "./token-bucket-trace.js";
import styles from "./preview.module.css";

function Inline({ text }: { text: string }) {
  return text
    .split(/(`[^`]+`)/g)
    .map((part, i) =>
      part.startsWith("`") ? (
        <code key={i}>{part.slice(1, -1)}</code>
      ) : (
        <Fragment key={i}>{part}</Fragment>
      ),
    );
}
function Text({ text }: { text: string }) {
  return text.split("\n\n").map((paragraph, i) => (
    <p key={i}>
      <Inline text={paragraph} />
    </p>
  ));
}
function Example({ number }: { number: PreviewLesson["number"] }) {
  return (
    <figure className={styles.example}>
      <figcaption>
        <span className={styles.label}>WORKED EXAMPLE</span>
        <span>Illustrated example</span>
      </figcaption>
      {number === "11" ? (
        <TokenBucketTrace />
      ) : number === "01" ? (
        <>
          <p className={styles.exampleTitle}>
            Five requests fit. The sixth waits outside.
          </p>
          <ol className={styles.requests}>
            {Array.from({ length: 6 }, (_, i) => (
              <li
                key={i}
                className={i === 5 ? styles.rejected : styles.allowed}
              >
                <span>Request {i + 1}</span>
                <strong>{i === 5 ? "Reject" : "Allow"}</strong>
                <span>Count: {Math.min(i + 1, 5)}</span>
              </li>
            ))}
          </ol>
          <p className={styles.caption}>
            The counter starts at 0. A rejected request leaves the count
            unchanged at 5.
          </p>
        </>
      ) : (
        <>
          <p className={styles.exampleTitle}>
            One shared allowance. One atomic decision.
          </p>
          <ol className={styles.atomic}>
            <li>
              <span>INPUT</span>
              <strong>100 concurrent attempts</strong>
              <p>Two independent clients</p>
            </li>
            <li>
              <span>ATOMIC OPERATION</span>
              <strong>Inspect · decide · update</strong>
              <p>One Redis script, one client-policy key</p>
            </li>
            <li>
              <span>EXPECTED RESULT</span>
              <strong>Exactly 5 allowed</strong>
              <p>Limit 5, within the same test window</p>
            </li>
          </ol>
          <p className={styles.caption}>
            An acceptance scenario from the lesson, not a live measurement.
            Validate arguments before writes and expire state at the aligned
            boundary.
          </p>
        </>
      )}
    </figure>
  );
}
export function Component() {
  const [lesson, setLesson] = useState<PreviewLesson>(lessons[1]);
  const [font, setFont] = useState("proportional");
  const heading = useRef<HTMLHeadingElement>(null);
  const previousLesson = useRef(lesson);
  useEffect(() => {
    if (previousLesson.current !== lesson) {
      heading.current?.focus();
      previousLesson.current = lesson;
    }
  }, [lesson]);
  const choose = (number: string) => {
    const next = lessons.find((item) => item.number === number);
    if (next) setLesson(next);
  };
  return (
    <div className={styles.preview}>
      <div className={styles.notice}>
        <strong>Design preview</strong>
        <span>
          Selected course excerpts · Study progress is not recorded here.
        </span>
      </div>
      <div className={styles.workspace}>
        <aside
          className={styles.sidebar}
          aria-label="Preview course navigation"
        >
          <p className={styles.label}>COURSE</p>
          <h2>Build a rate limiter</h2>
          <p className={styles.courseMeta}>Python · 30 lessons</p>
          <div className={styles.divider} />
          <p className={styles.label}>PREVIEW LESSONS</p>
          <nav className={styles.lessonLinks} aria-label="Preview lessons">
            {lessons.map((item) => (
              <button
                type="button"
                key={item.number}
                aria-label={`${item.number} ${item.title}`}
                aria-current={
                  lesson.number === item.number ? "page" : undefined
                }
                onClick={() => choose(item.number)}
              >
                <span className={styles.lessonNumber}>{item.number}</span>
                <span>{item.title}</span>
              </button>
            ))}
          </nav>
          <label className={styles.mobileSelect}>
            Preview lesson
            <select
              value={lesson.number}
              onChange={(event) => choose(event.target.value)}
            >
              {lessons.map((item) => (
                <option key={item.number} value={item.number}>
                  {item.number} · {item.title}
                </option>
              ))}
            </select>
          </label>
        </aside>
        <article className={styles.lesson} data-reading-font={font}>
          <div className={styles.lessonMeta}>
            <span>RATE LIMITER / LESSON {lesson.number}</span>
            <span className={styles.tag}>Python</span>
          </div>
          <h1 ref={heading} tabIndex={-1}>
            {lesson.title}
          </h1>
          <div className={styles.intro}>
            <Text text={excerpt(lesson.source, "Situation")} />
          </div>
          <div className={styles.toolbar}>
            <nav aria-label="Lesson sections">
              <a href="#understand">Understand</a>
              <a href="#build">Build</a>
              <a href="#verify">Verify</a>
              <a href="#reflect">Reflect</a>
            </nav>
            <label>
              Reading font
              <select
                value={font}
                onChange={(event) => setFont(event.target.value)}
              >
                <option value="mono">Mono</option>
                <option value="proportional">Sans</option>
              </select>
            </label>
          </div>
          <section id="understand" className={styles.section}>
            <h2>Understand the decision</h2>
            <div
              className={
                lesson.number === "11" ? styles.explanation : undefined
              }
            >
              <Example key={lesson.number} number={lesson.number} />
              {lesson.number === "11" && (
                <div className={styles.reading}>
                  <h3>Allow a burst. Limit the rate.</h3>
                  <Text text={excerpt(lesson.source, "Worked example")} />
                </div>
              )}
              {lesson.number === "01" && (
                <Text text={excerpt(lesson.source, "Trace")} />
              )}
            </div>
          </section>
          <section id="build" className={styles.section}>
            <h2>What you’ll build</h2>
            <Text text={excerpt(lesson.source, "Build")} />
            {lesson.number === "11" && (
              <div className={styles.codeBlock}>
                <div>
                  REFILL RULE <span>Python expression</span>
                </div>
                <pre tabIndex={0} aria-label="Python refill expression">
                  <code>min(capacity, tokens + elapsed * refill_rate)</code>
                </pre>
              </div>
            )}
            <details className={styles.hint} key={lesson.number}>
              <summary>Need a hint?</summary>
              <div>
                <Text text={excerpt(lesson.source, "Hint")} />
              </div>
            </details>
          </section>
          <section className={styles.section}>
            <h2>Try it in your editor</h2>
            <Text text={excerpt(lesson.source, "Guided exercise")} />
          </section>
          <section id="verify" className={styles.section}>
            <h2>How to verify it</h2>
            <Text text={excerpt(lesson.source, "Acceptance")} />
          </section>
          <section id="reflect" className={styles.reflection}>
            <h2>Reflect</h2>
            <Text
              text={excerpt(
                lesson.source,
                lesson.number === "01" ? "Explain before moving on" : "Explain",
              )}
            />
          </section>
          <p className={styles.endNote}>
            End of preview excerpt. Full lessons and saved study work will be
            connected in the reader.
          </p>
        </article>
      </div>
    </div>
  );
}
