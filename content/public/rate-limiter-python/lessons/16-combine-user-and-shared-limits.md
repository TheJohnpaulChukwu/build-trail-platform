## Before you begin

**Prerequisites:** Complete lessons 1–15; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

A group shares a network connection. You need a per-user allowance and a broader network budget, but denied requests should not silently spend unrelated accepted-work quota.

## Build

Start with two fixed-window policies: per user 3/60 seconds and per network 5/60 seconds. Our contract is **all-or-nothing consumption**: inspect every applicable policy, admit only if all fit, and consume all allowances only on admission. Report a deterministic reason if several policies reject; the suggested retry delay is the maximum of their required waits.

## Trace

At time 0 Alice uses three successful requests from network N. Her fourth fails the user policy and leaves network usage at three. Bob can then make two accepted requests from N. His third fails the network policy.

## Acceptance

Verify counts after each event. A rejected request must leave every relevant allowance unchanged. Test a user with exhausted quota moving to a fresh network: the user limit still applies.

## Technique

Coordinated admission is a small transaction. A later lock or Redis operation must cover the whole check-and-consume sequence, not each counter independently.

## Hint

Do not implement this by calling two independently consuming `check` methods and hoping to refund the first. Separate preview calculations from the eventual commit under one coordination mechanism.

## Explain

Counting all attempts is also a valid abuse-control policy. How would its results differ? The original tiered fixtures appear to count attempts differently; keep that exercise's compatibility behaviour separate from this course contract.

## Guided exercise

Make a table of Alice's user count, Bob's user count, and network N's count. Trace Alice's four attempts followed by Bob's three. Final accepted counts are Alice three, Bob two, network five.

Write the alternative “count every attempt” policy in a separate experiment and compare it. Both can be intentional; mixing them accidentally is the defect.

## Pass evidence

one rejection cannot partially consume accepted-work budgets.

## Stretch

combine windows of ten and sixty seconds. When both reject, calculate both waits and return the larger. Explain why this remains advisory under competing traffic.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
