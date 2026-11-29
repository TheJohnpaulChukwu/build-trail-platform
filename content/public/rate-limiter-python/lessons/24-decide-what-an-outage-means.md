## Before you begin

**Prerequisites:** Complete lessons 1–23; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

Redis is unavailable, slow, or returns a timeout. Your application still has to decide what to do.

## Build

Add explicit backend timeouts and a failure policy. For the course demo, expensive quiz generation fails closed with 503 when the quota store cannot be consulted. Search uses a conservative local fallback bucket with capacity 2 and refill 0.1 per second per process. Mark fallback decisions in logs and metrics. These are chosen demonstration policies, not universal defaults.

## Acceptance

Inject connection refusal, delayed response, and timeout. Quiz requests receive 503 rather than a misleading quota-exhausted 429. Search uses its documented fallback allowance. Restoring Redis resumes shared enforcement. Each request completes within a defined deadline rather than waiting indefinitely.

## Technique

Fail-open favours availability; fail-closed favours protection. A bounded fallback trades exact global enforcement for limited availability. With N processes, local capacity 2 can permit an aggregate initial burst of 2N.

## Circuit-breaker exercise

After three consecutive backend failures, stop contacting Redis for five seconds. Permit one probe after that interval; close on success and reopen on failure. Inject time in the tests. Ensure concurrent callers cannot all become the probe.

## Hint

A timeout may occur after Redis changed state. Do not automatically replay a consuming operation as if it certainly never happened.

## Explain

Which customer harm is worse for search, quiz creation, and a login endpoint: admitting excess traffic or rejecting valid work? Document your answer per operation.

## Guided exercise

Use a fake backend with modes “success,” “immediate error,” “slow,” and “committed but response lost.” Feed each through the application adapter and verify status codes and metrics.

For the circuit breaker, use a fake clock: three failures open it; before five seconds no probe occurs; at five seconds only one caller probes.

## Pass evidence

all requests remain bounded by deadlines and fallback admissions are identifiable.

## Stretch

start three app instances during a Redis outage. Demonstrate the six-request aggregate fallback burst and include that limit in the failure-policy documentation.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
