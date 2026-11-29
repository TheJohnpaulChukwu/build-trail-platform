## Before you begin

**Prerequisites:** Complete lessons 1–20; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

StudyShelf runs three application processes behind a load balancer. Each creates a capacity-5 limiter.

## Build

Simulate three independent instances and distribute fifteen simultaneous requests from Alice across them evenly. Then run the same experiment with two actual processes if you are comfortable with `multiprocessing`.

## Acceptance

Fifteen requests succeed across three independent full buckets even though the desired global burst is five. A lock in one process does not change this result. Show that using the server identifier as part of the quota key also creates separate allowances.

## Technique

This is a state ownership problem. If enforcement must be global, the decision needs shared state or deliberately allocated quotas. A routing trick alone is not a durable correctness guarantee.

## Hint

First reproduce the mistake deterministically with three ordinary objects. Real networking should add realism after the reasoning is clear.

## Explain

What guarantee could you make if each of the three instances received a fixed share of the total budget? What happens when one instance is idle and another is busy?

## Guided exercise

Distribute fifteen calls in round-robin order across three objects. Print both the worker ID and the shared logical user ID. Each worker admits five.

Now replace the three objects with one shared object in the simulator. Only five calls pass. Explain which assumption changed and why merely using the same class definition did not share state.

## Pass evidence

a before-and-after admission count of fifteen versus five.

## Stretch

restart one local worker mid-window and observe its renewed allowance. Explain why process restarts are also a quota correctness issue.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
