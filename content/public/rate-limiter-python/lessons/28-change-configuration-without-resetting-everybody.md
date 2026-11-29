## Before you begin

**Prerequisites:** Complete lessons 1–27; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

A limit decreases from ten tokens to five while users are active.

## Build

Validate configuration before activation. Separate a policy's identity from its version. For this exercise, a same-policy token-bucket update refills to the change instant under the old rate, then clamps to the new capacity and uses the new rate from that instant onward. Increasing capacity does not grant extra tokens immediately. Apply the transition atomically with respect to requests.

## Worked example

At change time a user has eight tokens. Reducing capacity to five leaves five. A user with two remains at two. Increasing capacity from five to ten leaves the current balance unchanged; it can refill toward ten afterward.

## Acceptance

Invalid policy data leaves the old policy active. Tests cover upgrades, downgrades, rate changes, and concurrent requests at the transition. Put the active policy version in decision logs. Do not simply change the key name and accidentally give every user a full new allowance.

## Technique

Configuration changes are state migrations. A consistent snapshot ensures one decision does not use an old capacity with a new refill rate.

## Hint

Begin with a single-process update under the existing lock. For distributed rollout, store the policy version and bucket transition data together or use a centrally coordinated activation; document any rollout gap.

## Explain

How would you roll back the configuration without silently restoring spent quota? Which product changes intentionally require a new allowance and which do not?

## Guided exercise

Create a table covering balances 0, 2, 5, and 8 when capacity drops from ten to five. Expected migrated balances are 0, 2, 5, and 5 at the change instant, after any refill under the old policy.

Test an increase from capacity five to ten with balance two: it remains two immediately. Inject invalid configuration and verify that requests continue under the last valid policy.

## Pass evidence

tested migration semantics and visible policy versions.

## Stretch

define how a still-depleted account behaves when the plan is upgraded. Compare “no immediate grant” with an explicitly approved promotional allowance.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
