## Before you begin

**Prerequisites:** Complete lessons 1–22; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

Fixed-window bursts remain a concern, and the app needs weighted quiz costs.

## Build

Store token balance and last-refill time in Redis. In one short script: read time, refresh the balance, cap it, check cost, subtract on acceptance, persist state, and return the decision. Keep all required state for one bucket in a single key. Use `TIME` as the shared time authority; it supplies server time rather than independent application clocks. See the [Redis TIME reference](https://redis.io/docs/latest/commands/time/).

## Numeric exercise

First reproduce Python results using the same units. Then represent time as integer milliseconds and tokens as scaled integers, choosing an explicitly supported refill precision. For rate 0.5 tokens/second, 1,000 units per token gives 0.5 units/ms; either retain the fractional remainder or calculate with integer numerators over a fixed denominator. Do not round away refill on every small request.

## Acceptance

Replay the lesson 11 and 12 traces through Python and Redis and compare decisions. Parallel calls never spend more than available capacity. A clock reading older than the stored timestamp must not create negative refill or move the stored timestamp backward; clamp the effective time and document the conservative result.

## Expiry exercise

Choose a TTL no shorter than the time needed to recover from the post-operation balance to a full bucket, rounded upward with a small implementation margin. Verify that deleting expired state cannot mint tokens early.

## Technique

Cross-language arithmetic and clock choice are part of the contract. Redis scripts execute atomically but block other server work while executing, so keep them bounded; see [Redis scripting](https://redis.io/docs/latest/develop/programmability/eval-intro/).

## Explain

Why does an application-side pipeline reduce round trips without necessarily making a conditional decision atomic? How would you test precision loss after thousands of tiny refills?

## Guided exercise

Reuse the Python token-bucket traces as input data for the Redis implementation. Record both decisions next to each other; differences should point to unit conversion, rounding, or update ordering.

Test an empty bucket with 100 requests at the same timestamp: all should reject, and none should advance time incorrectly. Advance by exactly the unit refill interval and admit one.

## Pass evidence

matching deterministic traces and correct weighted costs under concurrency.

## Stretch

test script reload after a script-cache miss. Reloading a script is different from retrying an operation with an unknown commit outcome.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
