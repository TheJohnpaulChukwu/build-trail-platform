## Before you begin

**Prerequisites:** Complete lessons 1–9; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

Millions of client keys make storing a timestamp for every accepted request expensive.

## Build

Implement an approximate sliding counter with only previous-window and current-window counts. Let `f` be the fraction elapsed in the current window. Estimate usage as `previous * (1 - f) + current`. For this exercise admit a unit-cost request only when `estimate + 1 <= limit`. This choice is part of the contract; comparing only `estimate < limit` produces different behaviour.

## Worked example

With limit 5, previous count 4, current count 2, and halfway through the current window: estimated usage is 4. The next request passes, bringing the estimate to 5. Another request at the same time fails.

## Acceptance

Rotate counts at a boundary. When two or more complete windows have passed, both historical counts are stale. Compare your decisions with the exact sliding log for events concentrated at the start and at the end of the previous window.

## Retry exercise

Keep current count fixed while searching for the earliest future time where estimated usage plus cost fits. If no time fits before the next boundary, rotate state in a temporary calculation and continue. Do not mutate actual state while estimating the wait. Test the estimate by evaluating just before and at the proposed time.

## Technique

Approximation compresses information. The formula assumes previous traffic was evenly spread; real bursts violate that assumption.

## Explain

Construct one trace where the counter underestimates live usage and another where it overestimates it. Keep the exact sliding log as your reference implementation.

## Guided exercise

Use a previous-window count of four and a current count of two. At fraction 0.5 the estimate is four, so one request fits. At fraction zero the estimate is six, so none fits. At fraction 0.75 the estimate is three, so two same-time requests fit under the chosen admission rule.

Now place the four old events all at the beginning of their window, then all at the end. The counter estimate stays the same while the exact log differs.

## Pass evidence

a comparison table showing both overestimation and underestimation.

## Stretch

compute the earliest retry analytically within the current window when the previous count is nonzero, then handle crossing a boundary.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
