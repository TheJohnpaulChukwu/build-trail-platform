## Before you begin

**Prerequisites:** Complete lessons 1–3; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

The fifth allowed request should not mean a permanent ban.

## Build

Store `window_start` and `count` per key. On every request, calculate the current window. If the stored window is older, begin with count zero. Apply lesson 1's decision to the current record.

## Acceptance

Alice uses five requests at time 10. At 59.999, reject. At 60, accept with four remaining. Bob remains independent. Jumping directly from time 10 to 600 resets once; do not loop through nine empty windows. Repeated rejected requests do not move the window boundary.

## Technique

Lazy renewal means refreshing a record when you next access it. It avoids a background timer just to reset each client.

## Hint

Compare stored and computed window identifiers rather than asking whether sixty seconds have elapsed since the most recent request.

## Explain

Why would updating the window start on every rejected request let repeated retries postpone recovery forever?

## Guided exercise

Use this sequence for one key: five requests at 10, one at 59.999, two at 60, and one at 600. Expect five initial acceptances, one rejection, two acceptances in the new window, then one acceptance after the large jump.

Print the stored window identifier and count after every event. Check that the second call at 60 sees the first call's updated count.

## Pass evidence

the boundary call has remaining four; the next has remaining three.

## Stretch

test a limit of one. This makes mistaken comparison operators and repeated resets especially visible.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
