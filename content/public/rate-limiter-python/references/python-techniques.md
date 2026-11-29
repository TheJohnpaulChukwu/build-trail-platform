## Python techniques and where they become useful

| Technique | First use | What you should be able to explain |
| --- | --- | --- |
| Dictionary lookup | Lesson 2 | Why identities partition state |
| Pure helper and boundary arithmetic | Lesson 3 | Why exact boundaries need separate cases |
| Named state and dataclasses | Lesson 6 | Which fields persist and which describe one decision |
| Unit and integration tests | Lesson 7 | What each test layer isolates |
| Deque | Lesson 9 | Why removal from the oldest end is efficient |
| Common interface or Protocol | Lesson 14 | How different algorithms can serve the same caller |
| Adapter and policy resolution | Lesson 15 | Why transport and business rules stay outside arithmetic |
| Transactional admission | Lesson 16 | Why checking and consuming several budgets must agree |
| Lazy expiry and bounded sweeps | Lesson 17 | Why cleanup can change correctness |
| Lock and context manager | Lesson 18 | Which full sequence requires exclusion |
| Injected clock and sleeper | Lessons 3 and 20 | How to test time without waiting |
| Atomic shared operation | Lesson 22 | Why network round trips can expose races |
| Circuit breaker | Lesson 24 | How repeated dependency failures are bounded |
| Idempotent operation record | Lesson 25 | What a duplicate can safely reuse |
| Model-based testing | Lesson 27 | How a simple model checks an optimised implementation |
| State migration | Lesson 28 | Why new settings must account for old balances |

Use these techniques where their problem appears. A single conditional does not need a factory class, and a small standalone algorithm does not need a repository abstraction until storage becomes interchangeable.
