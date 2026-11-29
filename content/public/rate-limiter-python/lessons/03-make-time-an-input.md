## Before you begin

**Prerequisites:** Complete lessons 1–2; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

Waiting sixty real seconds after every test makes experimentation painful.

## Build

Add a `now` argument and write a separate `window_start(now, window)` helper. Use `floor(now / window) * window`. Our windows are aligned to a shared origin: [0,60), [60,120), and so on. They do not begin with each client's first request.

## Acceptance

For a 60-second window: 0 → 0; 59.999 → 0; 60 → 60; 119.999 → 60; 120 → 120. Reject a zero or negative window during configuration. Early tests use nonnegative times.

## Technique

A pure helper depends only on arguments and has no side effects. You can test it without constructing requests or touching global state.

## Hint

`math.floor` means round down; it is not ordinary nearest-integer rounding.

## Explain

A user first arrives at time 47. Why does their allowance reset at 60 rather than 107? Draw both policies and describe which one you implemented.

## Guided exercise

Write table-driven assertions: loop through `[(0, 0), (59.999, 0), (60, 60), (120, 120)]` and compare the helper's output with the expected window start. Repeat with a ten-second window.

For a start time of 47, draw the aligned boundary at 60 and a hypothetical first-request boundary at 107. Explain why mixing the two creates inconsistent reset advice.

## Pass evidence

deterministic tests with no `sleep` call.

## Stretch

add a fake clock object with `now()` and `advance(seconds)`. Reject negative advances so later tests do not accidentally violate the monotonic-time assumption.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
