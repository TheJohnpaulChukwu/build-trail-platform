## Before you begin

**Prerequisites:** Complete lessons 1–16; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

One-time visitors leave millions of dictionary entries behind.

## Build

Add a bounded cleanup pass and an `active_keys` measurement. Remove fixed-window entries after their windows end; remove empty sliding logs after pruning; remove idle token buckets only once reconstructing a full bucket would give exactly the state they would otherwise have.

## Worked example

A bucket with capacity 5, balance 0, and rate 0.5 at time 0 is fully restored at 10. Deleting at 2 would recreate five tokens even though only one should exist. Deleting at or after 10 is safe if no other state depends on that record.

## Acceptance

Compare decisions with cleanup enabled and disabled on the same trace. They must match. Create 1,000 clients, advance past safe expiry, run cleanup, and show that state shrinks. A client with partial balance must retain its restriction.

## Technique

Expiry is part of correctness, not just memory optimisation. Sweep a limited number of entries per operation or use an expiry heap; avoid scanning every client on every request.

## Hint

An expiry heap needs a version or timestamp check so an old heap entry does not delete a recently updated record.

## Explain

What happens if attackers constantly introduce new identities before they expire? Add a configured state limit and document whether reaching it rejects new keys or uses a conservative fallback. Evicting active keys blindly grants fresh quota.

## Guided exercise

Make two identical limiters and replay the same workload. Enable cleanup only on one. Compare every decision. This is stronger than checking that a dictionary became smaller.

For token buckets, empty a capacity-five bucket at time zero. Try cleanup at 2 and at 10 with rate 0.5. The first must preserve partial depletion; the second may remove the state safely.

## Pass evidence

equivalent decisions before and after cleanup, plus a recorded decrease in inactive keys.

## Stretch

simulate 10,000 distinct identities at one timestamp. Measure peak state before expiry and apply the documented new-key capacity policy.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
