## Before you begin

**Prerequisites:** Complete lessons 1–29; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

Someone else should be able to run your project and understand what it guarantees.

## Build

Package the useful parts into a clear project: interchangeable algorithms, policy resolution, local and Redis backends, localhost HTTP demo, deterministic tests, failure injection, and experiment reports. Keep the leaky queue simulator as a separate component because scheduling is a different contract from immediate admission.

## Final acceptance demonstration

1. Start from documented setup instructions on a clean virtual environment.
2. Show separate users, server-owned plans, weighted costs, and the exact health bypass.
3. Demonstrate the fixed-window boundary burst and sliding-log prevention using one replay file.
4. Launch concurrent requests and show the configured quota is preserved by the chosen atomic backend.
5. Run two app workers sharing Redis and prove they share one allowance.
6. Stop or delay the quota backend and demonstrate the declared failure policy.
7. Repeat an admitted operation ID within its retention period and explain quota versus business deduplication.
8. Show cleanup preserving decisions and reducing inactive state.
9. Present a benchmark with environment details and limitations.
10. Change a policy without silently granting every client a fresh bucket.

## Write your README

Include the problem, chosen default algorithm, examples, setup, tests, state model, time source, identity trust boundary, accounting semantics, concurrency guarantees, outage behaviour, measurements, and known limitations. Explain what the provided course fixtures (and any optional legacy fixtures you chose to run) test separately from your broader suite.

## Oral review

Answer: why this algorithm; what causes boundary bursts; what atomicity protects; why TTL changes correctness; what a timeout leaves unknown; how clients avoid retry storms; and what you would change for several regions.

## Completion standard

You can predict a new traffic trace, explain a failing test from state transitions, and defend a tradeoff without saying only “the tests passed.”

## Guided exercise

Ask another person, or a fresh assistant session, to follow only your README. Record each missing instruction. Repair the setup until the demonstration is repeatable.

Prepare a five-minute walkthrough: problem and contract, one algorithm trace, concurrent enforcement, outage behaviour, and one limitation you would address next.

## Pass evidence

a reproducible project plus a written architecture explanation supported by tests and measurements.

## Stretch

choose exactly one extension—distributed multi-policy admission, durable queue execution, or controlled regional leasing—and write a design proposal with failure cases before coding it.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
