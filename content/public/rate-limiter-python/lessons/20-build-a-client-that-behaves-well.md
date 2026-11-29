## Before you begin

**Prerequisites:** Complete lessons 1–19; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

A client retries every rejection immediately and makes overload worse.

## Build

Write a small client retry policy with injected clock, sleeper, and random source. For a valid server delay, wait at least that long and add nonnegative jitter. If the header is absent or invalid, use capped exponential backoff. Stop at a maximum attempt count and an overall deadline.

## Example

For a 429 with delay 2 and sampled jitter 0.3, wait 2.3 seconds. With no advice, base 0.5 and cap 4 give fallback delays 0.5, 1, 2, 4 before optional jitter. The deadline always limits how long the operation may continue.

## Acceptance

A fake sleeper records the expected delays without real waiting. Test malformed and negative headers, success after one retry, perpetual rejection, and deadline exhaustion. Implement delay-seconds parsing first; supporting HTTP-date values is an additional exercise.

## Technique

Jitter spreads retries over time. Dependency injection makes nondeterministic behaviours reproducible in tests.

## Hint

Do not blindly retry side-effecting quiz creation after an ambiguous connection failure. A duplicate submission could create two jobs; lesson 25 separates duplicate handling from quota enforcement.

## Explain

What is the difference between throttling average arrival rate and limiting simultaneous in-flight work? As a short lab, use a semaphore to cap two concurrently executing expensive tasks, independently of the rate limiter.

## Milestone demonstration

Run the localhost API, show a useful 429 response, and show a test client honouring it. Explain why rate and concurrency limits solve different problems.

## Guided exercise

Use a list-backed fake sleeper that records requested waits and a deterministic random source that always returns 0.3. Simulate responses 429 with delay two, then 200. Assert one wait of 2.3 seconds.

Next simulate endless 429 responses. Verify the client stops at its maximum attempts or deadline instead of retrying forever.

## Pass evidence

no real sleep in the retry unit tests, and no retry before valid server advice permits it.

## Stretch

start twenty simulated clients with and without jitter. Compare how many retries fall on exactly the same timestamp.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
