## Before you begin

**Prerequisites:** Complete lessons 1–24; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

A quiz submission times out after the server admits it. The client retries without knowing whether a job was created.

## Build

Design separate identifiers for a quota decision and a business operation. For the quota lab, accept a stable, authenticated operation ID and atomically memoize successful admission with the quota mutation for a bounded period. Repeating the same ID and payload returns the original admission without another charge. The same ID with a different payload is a conflict. Temporary rejections are not memoized, so the same attempt may later be admitted.

## Acceptance

One operation ID submitted twice consumes quota once. Two different IDs consume twice. Reusing an ID with changed parameters returns a conflict. Simulate a lost response after the first operation committed, then retry and recover its recorded result.

## Technique

Idempotency means a repeat has the same intended effect. A memoized limiter decision does not itself prevent duplicate quiz jobs: the application also needs an operation record or a transactional job-creation design.

## Hint

Bind IDs to the authenticated user, endpoint, and request digest. Bound retention and explain what a retry after expiry means. Do not retain every ID forever.

## Explain

Draw the failure gap between “quota admitted” and “job persisted.” Propose an application-owned operation state machine: received, admitted, job created, completed. Identify the step that needs durable coordination instead of claiming exactly-once execution.

## Milestone demonstration

Two app workers share one allowance. An injected Redis outage produces documented behaviour. A lost admission response can be retried without silently spending twice during the retention period.

## Guided exercise

Write an operation table with owner, operation ID, request digest, admission result, creation time, and expiry. Replay the same ID twice, then change its payload.

For a lost-response test, let the first operation finish its mutation but raise a transport error before the caller sees the result. Retrying must recover the original admission.

## Pass evidence

one charge, repeatable result, conflict for changed payload, and documented retention expiry.

## Stretch

draw a sequence diagram showing where the application persists the quiz job. Mark every crash boundary and classify whether recovery can create a duplicate.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
