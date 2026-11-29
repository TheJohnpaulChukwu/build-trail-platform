## Before you begin

**Prerequisites:** Read [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md).

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

One person repeatedly presses “refresh notes.” You want to allow the first five actions and reject the sixth. There is no time window yet.

## Build

Write `allow_request()` using an integer counter. Compare the counter with 5 before incrementing it. Return a boolean; printing is the caller's job. A rejected request leaves the counter unchanged.

## Trace

Starting at 0, six calls return `True, True, True, True, True, False`. The final count is 5. Notice that a capacity of five permits the request arriving when the existing count is four.

## Acceptance

Verify the first, fifth, sixth, and seventh calls. The last two must both reject. Restarting the program creates new state.

## Technique

You are modelling a state transition: inspect the old state, decide, and possibly produce new state. This same shape appears in inventory reservations and account balances.

## Hint

Write the rejection branch first. Put the increment only in the acceptance branch.

## Explain before moving on

Why does incrementing before the comparison often produce an off-by-one error? What limitation makes this unusable for a customer who returns tomorrow?

## Guided exercise

Create a small file named `experiments/01_counter.py`. Write down the counter value before each of seven calls. Then implement your function and print the call number, decision, and resulting counter. Keep printing outside the decision function.

Introduce one intentional bug: change the rejection condition from `count >= limit` to `count > limit`. Predict which call will now pass incorrectly before running it. Fix it and save the trace.

## Pass evidence

a seven-row trace with five acceptances, two rejections, and a final count of five.

## Stretch

parameterise the limit and try 1 and 2. Do not add time yet.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
