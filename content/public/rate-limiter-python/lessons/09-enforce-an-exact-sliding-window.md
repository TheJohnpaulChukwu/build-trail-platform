## Before you begin

**Prerequisites:** Complete lessons 1–8; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

The product owner chooses five accepted requests in any trailing sixty seconds.

## Build

Implement `SlidingLogLimiter`. Store accepted timestamps in a `collections.deque` per client. At time `now`, remove timestamps less than or equal to `now - window`. The live interval is `(now - window, now]`. Accept if fewer than five remain, then append `now`. Do not append rejected requests.

## Worked example

Accept at 0, 10, 20, 30, and 40. At 59, reject with delay 1. At 60, discard the timestamp 0 and accept. A second call at 60 rejects with delay 10 because 10 is now the oldest retained timestamp.

## Acceptance

Reproduce that trace. Five requests at 59.9 followed by five at 60 admit only the first five. Equal timestamps must remain separate events, so a set is not suitable. A request exactly sixty seconds old no longer counts.

## Technique

A deque supports efficient removal from the front. Each accepted timestamp is appended once and removed once, giving amortized constant work per event; a single cleanup may still remove many entries.

## Hint

When full, the next slot appears at `oldest + window`.

## Explain

Why does this need more memory than a counter? For unit-cost requests and a limit L, why can each client's live queue be bounded by L?

## Guided exercise

Trace the queue after arrivals at 0, 10, 20, 30, 40, 59, 60, and 60. After the first call at 60 the queue should contain `[10, 20, 30, 40, 60]`. The second call at 60 must not append another timestamp.

Add a second test with five identical accepted timestamps. This catches implementations that accidentally deduplicate events.

## Pass evidence

retained queue values and rejection delays match the worked example.

## Stretch

compare a list that removes its first element with a deque on a large synthetic sequence. Explain the difference without relying only on a single timing result.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
