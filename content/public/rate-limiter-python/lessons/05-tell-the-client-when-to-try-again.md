## Before you begin

**Prerequisites:** Complete lessons 1–4; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

“Too many requests” without a delay encourages blind retries.

## Build

For a full fixed window, calculate `window_end = window_start + window` and `retry_after = window_end - now`. Return the delay alongside the decision. Report remaining capacity after an accepted request, and zero after rejection.

## Acceptance

Exhaust the quota before time 30. At 30, retry delay is 30. At 59.2, it is approximately 0.8; the HTTP value will be 1. At 60, accept with delay 0. After Alice's first accepted request, remaining is 4; after her fifth, it is 0.

## Technique

Separating decision data from its presentation keeps mathematical calculations independent of headers or console messages.

## Hint

Round up at the transport boundary, not each time you update state.

## Explain

Why would rounding 0.8 down to zero lead to a client retrying too early? Why is retry advice not a guarantee if other requests arrive first?

## Guided exercise

Create tests for a full window at times 30, 59.2, and 59.999. Compare the internal fractional delay with an approximate assertion. Separately test an adapter helper that applies `math.ceil` and produces delays 30, 1, and 1.

Keep a response example in your notebook with a 429 status and `Retry-After: 1`. Explain why rounding is presentation work.

## Pass evidence

independent arithmetic and formatting tests, including an accepted request with delay zero.

## Stretch

reject at time 59.2, then send a competing request at 60 before the original caller retries. Show why retry advice cannot reserve capacity.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
