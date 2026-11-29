## Before you begin

**Prerequisites:** Complete lessons 1–5; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

Global dictionaries leak between tests and make it difficult to create two independent limiters.

## Build

Introduce a `FixedWindowLimiter(limit, window)` class whose instance owns its dictionary. Return the shared `Decision` dataclass. Keep `check(key, now, cost=1)`; for now reject costs other than 1 as unsupported. Validate a positive integer limit and a positive window.

## Acceptance

All previous examples still pass. Two instances do not share state. Two keys in one instance remain independent. Invalid configuration fails immediately with a clear exception.

## Technique

Encapsulation means related state and behaviour live behind a small interface. Refactoring changes organisation while preserving observable behaviour. You do not need inheritance for this.

## Hint

Move the existing algorithm into a method before attempting to improve it.

## Explain

Which tests would catch accidentally leaving the dictionary at class scope, shared by all instances?

## Guided exercise

Create two limiter objects A and B. Exhaust Alice's allowance in A, then confirm Alice's first request in B passes. Next create a new A in a separate test and confirm it starts fresh.

Use the companion starter in this course folder at this stage if you want a prepared interface and tests. It deliberately contains an unfinished `check` method. It is a learning scaffold, not an implemented solution.

## Pass evidence

instance-isolation tests and unchanged results for earlier traces.

## Stretch

turn a state record into a small dataclass with named `window_start` and `count` fields. Compare readability with a two-item list.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
