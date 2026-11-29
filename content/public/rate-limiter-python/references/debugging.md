## A practical debugging routine

1. Reduce the failure to one client and a short timestamp sequence.
2. Write the expected state before and after every event.
3. Compare identity, policy, current time, retained state, decision, and next state in that order.
4. Determine whether the defect is arithmetic, state sharing, policy selection, or response formatting.
5. Add a regression test that would fail with the old behaviour.
6. Fix the smallest responsible component and rerun relevant earlier tests.

Common symptoms have useful suspects: too many requests pass at exactly a boundary means check window identity and comparisons; allowance never returns means check timestamps; users interfere means check keys; sequential tests pass but concurrent tests overshoot means inspect the critical section; Redis-only differences mean inspect units and serialization; cleanup grants fresh tokens means expiry is too short.

Do not “fix” a correct fixture by weakening its assertion. If the expected behaviour conflicts with your intended policy, make the two contracts explicit.
