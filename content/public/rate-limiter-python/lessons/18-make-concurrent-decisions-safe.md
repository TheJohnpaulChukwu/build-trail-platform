## Before you begin

**Prerequisites:** Complete lessons 1–17; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

Two workers both see one remaining token and both spend it.

## Build

First reproduce that interleaving with a test-only barrier between the read and update in an intentionally unsafe demonstration. Then protect the complete read, refresh, check, and update sequence with a `threading.Lock`. Use a single lock initially, including coordinated admission from lesson 16.

## Acceptance

With a frozen clock, a fresh capacity-5 bucket, and 100 unit-cost calls launched together, exactly five succeed. Repeat across several keys and confirm no state corruption. Keep the deliberate barrier outside the locked implementation; placing a two-party barrier inside an exclusive lock can deadlock the test.

## Technique

A race condition makes correctness depend on execution order. A critical section is the sequence that must appear indivisible. Python's GIL is not a transaction around your multi-step logic. The standard library documents lock acquisition and context-manager use in [threading](https://docs.python.org/3/library/threading.html#lock-objects).

## Hint

Use `with lock:` so exceptions release the lock. Holding a lock only for a dictionary assignment does not protect the earlier decision.

## Explain

Why does this protect threads in one process but not several independent server processes? As a stretch, compare a single lock with striped locks; keep multiple-policy lock acquisition in a consistent order.

## Guided exercise

Draw this unsafe interleaving: A reads one token; B reads one token; A admits and writes zero; B admits and writes zero. Two jobs were admitted although the final balance looks valid.

Reproduce it in the deliberately unsafe helper using synchronization hooks. Then run the real locked implementation with a barrier only at the start of calls.

## Pass evidence

five successful admissions out of 100 attempts at frozen time, plus a deterministic demonstration of the unsafe version.

## Stretch

test an exception inside the critical section and verify that another thread can still acquire the lock afterward.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
