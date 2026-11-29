## Reusing the original ShipThatCode exercises

The original download has eight groups and 25 input/output pairs. It does not contain the original lesson prose. Use its files as concrete compatibility examples, not as evidence that every intended hidden rule has been reconstructed.

| Original group | Related course lessons | Observed focus |
| --- | --- | --- |
| 01 why rate limit | 1–7 | Five-request starter, separate clients, reset and retry |
| 02 fixed window | 4–7 and 15 | Fixed windows, differing limits, response metadata |
| 03 sliding window | 8–10 | Rolling expiry and boundary behaviour |
| 04 token bucket | 11–12 | Refill, weighted work and response metadata |
| 05 leaky bucket | 13 | Scheduled responses and Date output |
| 06 distributed | 21–23 | Shared simulated allowance and key expiry directives |
| 07 tiered | 16 | Multiple limiting dimensions and rejection reasons |
| 08 full limiter | 15, 19 and 30 | Health bypass, plan-dependent bucket behaviour and metadata |

Optional: in your own separately obtained legacy project folder (not the BuildTrail starter), run one group with `bash run_tests.sh 04`, for example. The original README says exercises can require different behaviours, so running every group against one unchanged handler is not automatically a meaningful goal.

Preserve cumulative course algorithms in separate classes and isolate any original-fixture compatibility policy in the adapter. The original tiered examples show that rejected user attempts can affect network behaviour; the new lesson 16 deliberately uses all-or-nothing accepted-work accounting. Similarly, the new queue lesson defines its own reservation order and capacity semantics rather than claiming to duplicate every original Date header.

The downloaded distributed exercise uses simulated request headers and `@keys` directives. Passing it does not establish correctness with actual concurrent Redis clients. The new course explicitly adds that experiment.

Do not assume a universal meaning for an `X-RateLimit-Reset` header. Original fixtures give it algorithm-dependent values. In this course, the minimal public response uses Retry-After; any extra quota metadata must have a documented algorithm-specific meaning.
