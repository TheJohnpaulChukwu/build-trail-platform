## Before you begin

**Prerequisites:** Complete lessons 1–1; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

Alice's refreshing must not prevent Bob from reading notes.

## Build

Replace the single counter with a dictionary from client identifier to count. Accept a `key` argument. A missing key starts at zero. Use a fresh dictionary for each independent test.

## Acceptance

Alice makes six calls: five pass. Bob's first call still passes. Alice's seventh still fails. Alternating Alice and Bob does not mix their counts. An empty client identifier maps to a deliberate `anonymous` key in the adapter, not to an accidental new random identifier on each request.

## Technique

This is partitioning state by identity. A dictionary gives direct access to one client's record rather than scanning all clients.

## Hint

`counts.get(key, 0)` handles the first request. Do not store every client under the same literal string by mistake.

## Explain

If every anonymous visitor shares one key, who else suffers when one visitor exhausts it? Why will accepting arbitrary, unverified client names eventually let someone evade the limiter?

## Guided exercise

Replay the keys `alice, alice, bob, alice, bob, alice, alice, alice` with limit five. Alice's sixth call is the only rejection. Bob finishes with count two.

Now deliberately alias both clients to the same dictionary entry and watch the test fail. Use this to distinguish a bad identity resolver from a bad counting algorithm.

## Pass evidence

one test for an interleaved sequence and one for a previously unseen client after Alice exhausts her allowance.

## Stretch

represent the key as `("search", "alice")`. Show that `("quiz", "alice")` is a different allowance only because you explicitly chose that scope.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
