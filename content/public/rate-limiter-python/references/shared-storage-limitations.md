## Shared storage limitations to include in your design

A single Redis instance with an atomic script provides a coordinated decision while that instance is reachable and preserves its state. Replication, failover, persistence, eviction, and a server restart can change the durability of quota records. Do not describe the demonstration as a strict global guarantee through every failure.

For multi-policy Redis admission, all keys involved must be updated by one coordinated operation. In Redis Cluster, scripts accessing multiple keys require compatible key placement; grouping every tenant under one slot can create a hot spot. Treat the distributed form of lesson 16 as a deliberate advanced extension, not something accomplished by calling two scripts in sequence.

A shared server time reduces disagreement among application clocks but is still wall time and can be adjusted. Clamp backwards time conservatively and document how forward jumps affect replenishment. Monotonic timestamps from separate machines are not interchangeable shared timestamps.

Rate limiting is not the same as authentication, billing, durable job scheduling, or network protection. It can support those systems, but each has additional state and failure requirements.
