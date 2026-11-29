## Algorithm comparison

| Approach | State per active key | Promise | Main tradeoff |
| --- | --- | --- | --- |
| Fixed window | Window identifier and count | At most L admitted units per aligned window | Adjacent windows permit a concentrated boundary burst |
| Sliding log | Accepted timestamps | Exact trailing-window count for unit requests | Memory grows with the configured allowance |
| Sliding counter | Two counts and window identifier | Approximate trailing usage | Assumes an event distribution it does not retain |
| Token bucket | Balance and last update | Burst capacity plus replenishment over time | Does not enforce an exact rolling-window count |
| Leaky queue | Pending jobs or reservations | Controlled dispatch spacing | Waiting, cancellation, capacity and durability |
| GCRA | Virtual arrival time | Burst tolerance with an emission interval | Less intuitive arithmetic; parameter conventions matter |

O(1) state means a constant number of values **per key**, not constant memory for the whole service. A million distinct keys still require a million records. The exact sliding log's queue is bounded by L in this course because rejected requests are not retained and requests cost one.
