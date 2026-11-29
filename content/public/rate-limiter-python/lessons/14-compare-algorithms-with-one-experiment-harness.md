## Before you begin

**Prerequisites:** Complete lessons 1–13; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

“Which algorithm is best?” has no useful answer until you name the workload and requirement.

## Build

Replay four workloads against fixed windows, sliding logs, approximate sliding counters, and token buckets: steady traffic, a sudden burst, a boundary burst, and many idle clients. For the leaky queue, report scheduled starts and delay separately from immediate accept/reject decisions.

## Acceptance

Save a table of accepted, rejected, maximum observed short-interval burst, and stored state size. Use identical identities and arrival events. State each algorithm's parameters; token bucket capacity 5 with rate 5/60 is not the same guarantee as five in every rolling sixty seconds.

## Technique

A common interface is a strategy pattern: callers choose behaviour by providing an interchangeable implementation. Introduce it because you now have several algorithms, not to satisfy a pattern checklist.

## Expected conclusions

Fixed windows allow a boundary burst. Sliding logs enforce the exact rolling rule. Sliding counters trade accuracy for small state. Token buckets explicitly allow bursts while bounding replenishment. Queues smooth dispatch at the cost of waiting and queue management.

## Explain

Choose an algorithm for search, paid quiz generation, and a single slow email sender. Support each choice with an observed trace.

## Milestone demonstration

Present one timeline where two correct algorithms disagree, and explain the different promises rather than declaring one broken.

## Guided exercise

Create a replay report with one row per algorithm and workload. Include the configured limit or capacity and refill rate so the comparison is interpretable.

For an exact rolling quota, mark the sliding log as meeting that requirement. Do not call the approximate counter incorrect merely because it disagrees; instead quantify how it disagrees.

## Pass evidence

four workloads, reproducible inputs, and three short product recommendations supported by traces.

## Stretch

write a minimal Python Protocol for immediate admission algorithms. Keep the queue scheduler outside it because it returns scheduled work, not immediate execution permission.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
