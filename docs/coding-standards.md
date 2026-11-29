# Coding standards

BuildTrail follows KISS: keep the implementation simple, direct and easy to understand. A developer should be able to follow the normal path, failure paths and data changes without decoding clever tricks. These rules apply to TypeScript, SQL, tests and tooling, alongside the branching policy and applicable engineering rules.

## Prefer straightforward code

- Implement the current requirement with the simplest design that preserves correctness, security and testability.
- Use descriptive names, explicit conditions and ordinary control flow. Prefer guard clauses and named intermediate values when they make intent clearer.
- Avoid nested ternaries, dense one-liners, obscure coercions, side effects inside expressions and complicated chains that hide the order of operations. Use a normal loop when it is easier to read.
- Keep functions and modules focused on one responsibility. Extract a helper when it expresses a meaningful operation, not merely to move a few lines elsewhere.
- Prefer plain functions and data objects. Use a class when it has a clear responsibility and needs to own state or a resource lifecycle; do not wrap every function in a class.
- Add abstractions, interfaces and generic types only when they solve a concrete problem. Existing provider boundaries and security boundaries have a purpose; speculative frameworks, generic repositories and inheritance trees do not belong in this project.
- Keep small, harmless duplication when removing it would require a harder-to-understand abstraction. Share domain rules and security checks where duplication could cause inconsistent behavior.
- Keep dependencies explicit. Avoid hidden global state, surprising mutations and action at import time in application modules.
- Make failure handling clear. Do not swallow errors, return success after failure or use type assertions to bypass runtime validation.
- Preserve authorization, constraints, transaction boundaries, locking and retry guarantees. KISS does not justify removing required safeguards. Explain necessary complexity instead.

## Make TypeScript and SQL readable

Use precise types and validate untrusted values at boundaries. Prefer straightforward unions and narrowing over complicated type-level machinery. Use names from the domain, such as `courseId`, `publishedVersion` and `isOwner`, rather than vague abbreviations.

Format SQL with visible columns, constraints, joins and branches. One top-level statement per migration file does not mean one line per file. Name constraints and helpers clearly. Keep authorization conditions and transaction/lock order easy to inspect; do not bury them in oversized functions or opaque dynamic SQL.

For SQL layout:

- Use two-space indentation and lowercase SQL keywords, matching the migrations.
- Put each table column and table-level constraint on its own line.
- Split long conditions across lines; indent nested conditions and subqueries so their grouping is visible.
- Keep `if`, `then`, branch statements and `end if` readable on separate lines. Never pack a whole branch onto one line.
- Separate function options, joins and query clauses where that makes their purpose easier to scan.
- Preserve literal values, expression grouping, statement order and security behavior during formatting changes.
- Edit canonical migrations and regenerate Supabase copies with `npm run db:prepare`; review both through `npm run db:check`.

Tests should describe behavior, show the important setup and assert the actual outcome. Avoid test helpers that hide the scenario being tested. Tooling should expose its inputs, side effects and failure conditions clearly.

## Comments and class documentation

Use standard `/** ... */` JSDoc/TSDoc comments above a class, exported function or interface when its purpose or contract is not clear from the name and types. Class comments should start with a short statement of responsibility. Add only relevant details about invariants, ownership, side effects, resource lifecycle or surprising failure behavior.

For example, a future stateful save coordinator might need this comment:

```ts
/**
 * Coordinates saves for one learner record.
 *
 * Sends one request at a time. Edits made during an active request remain dirty
 * until a later request acknowledges them. Dispose on account change to cancel
 * pending work and prevent an old response from updating the next account.
 */
```

This is a documentation example, not a requirement to introduce that class. Ordinary functions and modules use the same comment style when they need a contract explanation.

- Explain why a rule exists, especially for security decisions, concurrency, compatibility and non-obvious algorithms.
- Document method parameters, return values and thrown errors only when the name and type do not explain their meaning. Use `@param`, `@returns`, `@throws` or `@example` where useful; omit empty or repetitive tags.
- Add a short inline comment beside a subtle operation rather than a long explanation far from it. In SQL, use `--` comments for the invariant or reason behind a constraint, trigger or lock.
- Do not narrate obvious code, repeat a class name as its description, add boilerplate to every getter or maintain author/date/change-history banners. Git records history.
- Keep comments accurate when behavior changes. Remove stale explanations and dead commented-out code.
- If code needs a paragraph to explain a simple operation, first try clearer names or simpler control flow. Comments supplement readable code; they do not excuse unnecessary complexity.

## Review expectations

Before committing, check that a new contributor can follow the code and answer:

- What does this module do, and why is each abstraction necessary?
- Where are inputs validated, permissions checked and data changed?
- Are the success and failure paths explicit?
- Would a simpler implementation preserve the required behavior?
- Do comments explain the non-obvious contract and match the code?

Apply these standards to new and modified code. Keep readability refactors scoped and behavior-preserving, with relevant tests. Do not rewrite unrelated code or alter applied migrations merely to satisfy style.

## Explain changes in plain language

PR descriptions and progress summaries must lead with what the change lets a user or the platform do. State whether there is something visible to try, or whether the change is backend groundwork. Give a concrete example when useful. Explain what remains unfinished before listing technical implementation details and test evidence. Avoid unexplained jargon and do not present database groundwork as a completed user feature.
