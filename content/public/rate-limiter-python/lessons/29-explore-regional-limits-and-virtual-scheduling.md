## Before you begin

**Prerequisites:** Complete lessons 1–28; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

StudyShelf has customers in two regions. A single global store adds latency, but separate stores can each grant the entire allowance.

## Build a simulator

Compare three policies with a global budget of ten units: one central decision point; two independent full budgets; and static regional allocations of six and four. Distribute requests unevenly and record accepted work and unused capacity.

## Acceptance

Independent full budgets can admit twenty. Static six-plus-four allocations never exceed ten before refill, but a region can reject while the other has unused capacity. A central authority enforces the shared budget only while requests successfully coordinate with it and its state assumptions hold. State what happens during a partition instead of promising all properties simultaneously.

## Technique

Quota leasing allocates a bounded portion of budget to a worker or region. Lease transfer needs authority and expiry rules so two owners cannot spend the same allocation. Do not implement cross-region coordination as a casual cache.

## Advanced algorithm lab

Implement the Generic Cell Rate Algorithm, GCRA, using a theoretical arrival time TAT. Let T be the interval per unit and B the burst capacity. Initialise a new key's TAT to now. For a unit request, allow if `now >= TAT - (B - 1) * T`; on acceptance set `TAT = max(now, TAT) + T`. On rejection wait until the threshold. With B=3 and T=2 seconds, three calls at time 0 pass; the fourth waits until 2. Verify the trace and compare with a capacity-3 bucket refilling at 0.5/second. Keep costs at one for this lab.

## Explain

How can one virtual timestamp represent burst tolerance? What must be coordinated when moving a leased regional budget?

## Guided exercise

Send eight requests to region A and two to region B with allocations six and four. Static allocations admit eight overall and reject two in A despite unused capacity in B. A central ten-unit pool can admit all ten.

Next send ten to each region using independent full budgets and observe twenty admissions. Make the overshoot visible.

## Pass evidence

the three policies' outcomes and the GCRA trace of three admissions at zero, rejection, then acceptance at two.

## Stretch

sketch a quota-lease transfer with an acknowledgement. Identify what prevents both regions from spending the transferred units if the acknowledgement is lost.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
