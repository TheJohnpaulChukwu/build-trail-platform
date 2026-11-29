## Before you begin

**Prerequisites:** Complete lessons 1–7; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

A student discovers that sending requests just before and after a minute boundary produces a larger burst than expected.

## Build

Create a deterministic traffic replay function. It accepts a list of `(timestamp, client, cost)` events and records decisions without sleeping. Preserve event order when timestamps are equal.

## Experiment

Send five requests at 59.9 and five at 60.0. All ten pass a 5-per-60-second fixed window, although only 0.1 seconds separate the bursts. This is a property of aligned windows, not an implementation bug.

## Acceptance

The report records ten accepted requests. Ten requests all at 59.9 produce five acceptances and five rejections. A second client receives its own allowance.

## Technique

An adversarial workload deliberately targets a design's weakest assumption. A state trace is often more useful than staring at the implementation.

## Hint

Reuse the algorithm unchanged; this lesson adds an experiment, not a patch.

## Explain

What does “five per minute” mean to a product owner? Rewrite it precisely as either five per aligned minute or five in any rolling sixty seconds.

## Guided exercise

Draw a timeline from 59.8 to 60.1 seconds. Mark five arrivals at 59.9 and five at 60. Put a vertical line at the fixed-window boundary. Count admissions per aligned window and then across the 0.1-second interval.

Save the replay as data rather than hardcoding it into the algorithm. Add a report function that can later run the same arrivals through other implementations.

## Pass evidence

ten admissions under fixed-window rules and a written statement of the actual promise.

## Stretch

move both groups to time 59.9 and confirm only five succeed.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
