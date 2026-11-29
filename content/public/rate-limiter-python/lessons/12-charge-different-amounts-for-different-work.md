## Before you begin

**Prerequisites:** Complete lessons 1–11; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

Reading a note costs one unit; generating a quiz costs three. A request count alone treats unequal work as equal.

## Build

Extend the token bucket to positive integer costs. Read costs from server-owned policy. Reject zero, negative, boolean, non-integer, and above-capacity costs before changing state. An above-capacity request can never become admissible under this policy, so represent it as invalid input rather than an ordinary temporary rejection.

## Worked example

Capacity 5, rate 1: quiz at time 0 consumes 3, leaving 2. Another quiz at time 0 rejects with a one-second wait. A note at time 0 passes, leaving 1. At time 2, a quiz passes, leaving 0.

## Acceptance

Reproduce that sequence. An invalid cost leaves both balance and timestamp unchanged. A request cost equal to capacity passes when full. A rejected expensive request does not prevent a cheaper affordable request from succeeding.

## Technique

Validate before mutation. Keep units explicit: tokens, tokens per second, seconds, and tokens per operation.

## Hint

Python booleans are a subtype of integer; decide deliberately whether `True` is a valid cost. Our contract says it is not.

## Explain

Should failed downstream work refund tokens? Describe the abuse and accounting consequences of each choice. For this course, admission consumes quota even if later application work fails.

## Guided exercise

Implement a server-owned cost table: search costs one, quiz costs three. Treat the incoming route as a lookup input, never as authority to choose the cost.

Test invalid inputs using subtests: 0, -1, 1.5, True, and capacity plus one. Snapshot state before each case and confirm no mutation afterward.

## Pass evidence

the weighted trace in the lesson and invalid-input tests.

## Stretch

replace integer request costs with integer “work units” for a batch endpoint. Explain how the policy would estimate cost before running expensive work.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
