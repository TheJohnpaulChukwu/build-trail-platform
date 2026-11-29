## Before you begin

**Prerequisites:** Complete lessons 1–10; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

A student may reasonably load several notes at once, but should not sustain unlimited traffic.

## Build

Implement `TokenBucketLimiter(capacity, refill_rate)`. Store tokens and the last update time per client. New clients start full. Before deciding, refill with `min(capacity, tokens + elapsed * refill_rate)`. If enough tokens exist, deduct the request cost. Otherwise leave the refilled balance unspent. Save the refreshed timestamp on both paths.

## Worked example

Use capacity 5 and refill rate 0.5 tokens per second. Five requests at time 0 empty the bucket. At time 1, only 0.5 token exists, so reject with delay 1. At time 2, one token exists, so accept and return to zero.

## Acceptance

Verify the trace, a fresh second client, and a long idle period: idle time must never accumulate more than five tokens. Repeated rejection must not double-count elapsed time. At rate 2, an empty bucket allows a unit request after 0.5 seconds.

## Technique

This is lazy continuous replenishment. No background task is needed to drip tokens into every bucket.

## Hint

For a valid rejected cost, wait equals `(cost - tokens) / refill_rate`. Keep fractions internally. Use approximate comparison for expected floating-point test values, without adding a large epsilon that grants extra quota.

## Explain

Capacity controls burst size; refill rate controls sustained usage. Which changes if the app needs to permit larger page loads without increasing its long-term request budget?

## Guided exercise

Keep a ledger with columns for time, previous balance, elapsed time, refilled balance, cost, decision, and final balance. Replay five calls at zero followed by calls at 1, 2, and 100.

At 1, the rejected call saves a half-token balance and update time 1. At 2, refill only the interval from 1 to 2. A common bug incorrectly adds time since zero again.

## Pass evidence

the long-idle call begins with no more than five tokens.

## Stretch

use a fake clock to replay 1,000 small intervals and compare total replenishment with one equivalent large interval.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
