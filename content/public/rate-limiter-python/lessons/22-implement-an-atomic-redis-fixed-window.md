## Before you begin

**Prerequisites:** Complete lessons 1–21; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

Every application worker needs to consult the same allowance.

## Build

Use one development Redis instance and a short Lua script that performs the complete operation: obtain a consistent server time, identify the aligned window, read the count, reject if full, otherwise increment, and set expiry to the window end. Store enough state under one logical client-policy key to distinguish windows. The script returns a decision record. Validate all arguments before writes.

## Setup

Install Redis by following its [installation documentation](https://redis.io/docs/latest/operate/oss_and_stack/install/), using a local instance or your existing container setup. In your working project's virtual environment, install the Python client with `python -m pip install redis`. Record the tested server and client versions in your README. Use a dedicated test key prefix and delete only keys created by these tests.

## Acceptance

Two independent clients share the same quota. With limit 5 and a fixed test time, 100 concurrent attempts admit exactly five. The key expires at the aligned boundary, not sixty seconds after the latest request. After expiry the next window permits five again.

## Technique

An atomic increment protects one operation, but a conditional read-decide-write needs coordinated execution. Redis's [INCR documentation](https://redis.io/docs/latest/commands/incr/) discusses counters, expiration, and the race created by separate commands. A Lua script teaches the general atomic decision pattern; other server features may offer alternatives in particular versions.

## Hint

Use a test-only script variant with supplied timestamps for deterministic arithmetic tests; the application version obtains time from Redis. Do not expose arbitrary client timestamps as a production capability.

## Explain

What can happen if a process increments a count and crashes before sending a separate expiry command? Why does atomic execution not mean failed scripts automatically roll back earlier writes?

## Guided exercise

Before writing Lua, write its steps in plain language and list every field it reads and changes. Mark the point at which the operation makes its decision.

Write integration tests with a dedicated test prefix. Use frozen timestamps for concurrent arithmetic tests and a separate small real-time expiry test with generous bounds to avoid fragile exact sleeps.

## Pass evidence

two independent Redis clients share the same fixed-window state and stale keys expire.

## Stretch

simulate the unsafe increment-then-expire sequence with an injected crash between commands. Show the surviving key and explain how the atomic design avoids that gap.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
