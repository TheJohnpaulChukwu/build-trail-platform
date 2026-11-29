## Before you begin

**Prerequisites:** Complete lessons 1–25; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

Users report unexpected rejection. You need to distinguish genuine overuse, configuration mistakes, and backend failure.

## Build

Record counters for allowed, limited, invalid, and backend-failed decisions; measure decision latency; track active state and fallback use. Use bounded labels such as algorithm, route group, policy version, and reason. Log a request correlation ID for diagnosis without storing credentials.

## Acceptance

A scripted sequence of five allowed, one limited, and one backend failure increments the right three categories. Backend failure is not counted as quota exhaustion. Thousands of user IDs do not create thousands of distinct metric label combinations.

## Technique

Observability makes internal decisions inspectable through measurements and events. High-cardinality labels, such as one time series per user, can make the monitoring system expensive.

## Hint

A structured log entry can include a redacted or pseudonymous account reference when needed; never include raw API keys. Keep standard output clean when running the original text fixture adapter.

## Explain

What would a high rejection rate mean during an abusive burst? Why could that be healthy protection rather than an incident? Choose an additional signal that would reveal harm to normal users.

## Guided exercise

Replay a known seven-event scenario and calculate expected counters before implementing instrumentation. Verify emitted measurements against those expectations.

Generate 1,000 unique client IDs and inspect the number of metric label sets. It should depend on the bounded policy and reason values, not the number of clients.

## Pass evidence

accurate decision categories and no credentials in diagnostic output.

## Stretch

design a simple dashboard with rejection ratio, backend failure rate, decision p95 latency, and active keys. Explain which combination would trigger investigation.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
