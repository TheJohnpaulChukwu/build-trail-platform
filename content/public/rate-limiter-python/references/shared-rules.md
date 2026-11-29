## The shared rules

Unless a lesson explicitly changes them, the teaching examples use a limit of **5 accepted requests in 60 seconds per client**, request cost 1, and nondecreasing simulated time. Requests at the same timestamp are allowed as inputs. Rejections do not consume quota.

A **key** identifies the allowance, for example `("user", "alice", "search")`. **State** is what the limiter remembers. A **policy** describes the allowed usage. A **decision** reports whether this request may proceed.

Use explicit timestamps in algorithm tests. Advancing a variable is faster and more reliable than sleeping for a minute. Later, inject a clock: pass in a function that supplies time, so tests control it.

After lesson 6, expose this contract:

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class Decision:
    allowed: bool
    remaining: int
    retry_after: float
    reason: str = "allowed"

# Illustrative interface; you implement the method.
# limiter.check(key, now, cost=1) -> Decision
```

`remaining` is whole units left after this attempt. `retry_after` is 0 for acceptance and the earliest delay for this rejected request under unchanged policy and no competing traffic. It is advice, not a reserved future slot. Validate invalid configuration or impossible costs separately; do not promise a finite wait for a request that can never fit.

In the algorithm core, retain fractional seconds. Only the HTTP adapter rounds a positive delay upward to an integer for `Retry-After`.
