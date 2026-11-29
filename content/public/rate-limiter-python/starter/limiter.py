"""Learning scaffold for lessons 6 and 7. The admission algorithm is yours to build."""
from dataclasses import dataclass
import math


@dataclass(frozen=True)
class Decision:
    allowed: bool
    remaining: int
    retry_after: float
    reason: str = "allowed"


class FixedWindowLimiter:
    def __init__(self, limit=5, window=60):
        if isinstance(limit, bool) or not isinstance(limit, int) or limit <= 0:
            raise ValueError("limit must be a positive integer")
        if (isinstance(window, bool) or not isinstance(window, (int, float))
                or not math.isfinite(window) or window <= 0):
            raise ValueError("window must be positive and finite")
        self.limit = limit
        self.window = window
        self._states = {}

    def check(self, key, now, cost=1):
        """Use nondecreasing timestamps. Only unit cost is supported at this stage."""
        # 1. Validate cost before changing state.
        # 2. Calculate the aligned window containing now.
        # 3. Load or renew this key's state.
        # 4. Reject a full window without consuming more quota.
        # 5. Otherwise increment and return the remaining allowance.
        raise NotImplementedError("Implement lessons 4–6 here.")

