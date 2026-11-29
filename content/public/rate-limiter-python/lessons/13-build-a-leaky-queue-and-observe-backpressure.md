## Before you begin

**Prerequisites:** Complete lessons 1–12; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

A quiz worker can begin only one job every two seconds. You want to smooth work instead of releasing an immediate burst.

## Build

Implement a simulated FIFO scheduler with capacity three pending reservations, including reservations due at the current instant until they are drained. Before considering an arrival, remove reservations whose scheduled time is less than or equal to now. If fewer than three future reservations remain, schedule the new job at `max(now, next_start)`, then advance `next_start` by two seconds. Return a reservation with `scheduled_at`; do not pretend this has the same return meaning as an immediate limiter decision.

## Trace

Four ordered arrivals at time 0 reserve start times 0, 2, 4, and 6. The immediate reservation at 0 is drained before the second arrival, leaving three future reservations after the fourth. A fifth arrival at 0 rejects; the earliest queue slot opens at 2.

## Acceptance

Reproduce the trace and FIFO order. At time 2 a new job can reserve time 8. After a long idle period, the next job starts immediately. No real sleeping is needed in the simulator.

## Technique

Backpressure tells producers that downstream capacity is limited. A queue converts burst size into waiting time; it needs bounds and cancellation rules.

## Hint

Write your event ordering and capacity definition before coding. “Leaky bucket” can also describe a meter that rejects immediately; this lesson deliberately implements a shaping queue.

## Explain

Why should an HTTP request not hold a worker asleep for a long queue delay? Design a job-ID response and polling endpoint as a stretch exercise.

## Guided exercise

Write a table for five arrivals at time zero. Record pending reservations before draining, after draining, and after admission. Your scheduled starts should be 0, 2, 4, 6, then rejection.

Do not run a real sleeping worker. First prove scheduling order with timestamps. Then, as a separate optional adapter, a worker can wait until a reservation is due.

## Pass evidence

queue capacity counts only future reservations after the drain step, and the fifth request gets delay two.

## Stretch

cancel the reservation at time four. Decide whether later reservations keep their slots or are compacted, then write a test for your chosen policy.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
