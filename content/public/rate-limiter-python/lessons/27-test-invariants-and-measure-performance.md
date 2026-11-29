## Before you begin

**Prerequisites:** Complete lessons 1–26; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

A few sample sequences pass, but you need stronger evidence.

## Build

Add seeded random traffic and a simple reference model. An invariant is a property that must hold across many inputs. For a fixed window, accepted unit requests per key per aligned window never exceed L. For a sliding log, every trailing W-second interval contains at most L accepted unit requests. For a token bucket starting full, admitted cost over a duration T cannot exceed capacity plus refill_rate times T. Include the initial burst consistently when defining the interval.

## Acceptance

Run at least 1,000 generated events with recorded seeds and nondecreasing timestamps. Check quota bounds, client isolation, nonnegative balances, and no over-capacity refill. Compare the optimised implementation with the reference for the same exact algorithm; the approximate sliding counter is deliberately different.

## Benchmark exercise

Separate deterministic correctness tests from real-time throughput measurement. Compare local and Redis backends on your machine; record workload, concurrency, versions, payload, and whether Redis is local. Report median and p95 latency along with throughput, rejections, and errors. Do not compare a sequential test with a concurrent one as if only the backend changed.

## Technique

Model-based testing compares an implementation against a simpler trusted specification. Benchmarking measures a particular setup rather than proving a universal performance claim.

## Hint

Pre-generate input so random generation is not mistaken for limiter cost. Warm up connections, measure multiple runs, and report variability.

## Explain

Can a very fast implementation still be wrong? Produce a deliberately unlocked version that is fast but violates the quota invariant under controlled concurrency.

## Guided exercise

Generate timestamps using a seeded random source and nonnegative increments. Print the seed when a test fails so the exact run can be reproduced.

Use a deliberately simple sliding-window reference that scans accepted events. Compare it with the deque implementation. Optimisation matters only after both agree.

## Pass evidence

at least 1,000 events, reproducible seeds, invariants, and a benchmark table with setup details.

## Stretch

shrink a failing random trace by repeatedly removing events while preserving the failure. A five-event explanation is easier to debug than a thousand-event log.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
