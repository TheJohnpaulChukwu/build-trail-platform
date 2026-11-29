## Before you begin

**Prerequisites:** Complete lessons 1–14; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

StudyShelf has free and pro users, note searches, and expensive quizzes. Scattering conditionals throughout every algorithm will make changes risky.

## Build

Add `resolve_identity(request)` and `select_policy(identity, method, path)`. A trusted account table maps demo credentials to user IDs and plans. Use a tuple key containing the policy scope and user ID. Route queries by parsed pathname: `/notes?q=python` and `/notes?q=redis` share the search policy.

## Course policy

Free users get a token bucket with capacity 5 and refill 0.5 units/second; pro users get capacity 10 and refill 1. Search costs 1 and quiz creation costs 3. Give search and quiz separate buckets for this lesson. A later exercise may combine them deliberately. Only exact `GET /healthz` bypasses the limiter.

## Acceptance

Alice is free and Bob is pro. Spoofing `X-Plan: pro` does not upgrade Alice. Changing a query string does not create a new allowance. `GET /healthz?verbose=1` matches the parsed health pathname; `GET /healthz-extra` and `POST /healthz` do not bypass. Unknown credentials are rejected before user quota is allocated.

## Technique

Separating policy selection from mechanism lets the same algorithm implement different business rules. An adapter translates application-specific inputs into the algorithm's stable contract.

## Hint

Keep trusted identity separate from arbitrary incoming headers. Do not use a raw credential as a Redis key or log label.

## Explain

Why does a client-supplied plan header work in a toy fixture but fail as a real authorisation boundary?

## Guided exercise

Build a trusted demo account mapping with two opaque test credentials. Incoming credentials resolve to an account record; the account record supplies the plan. Test an invalid credential and a spoofed plan header.

Use `urllib.parse.urlsplit(target).path` to isolate the path. Write the health-route cases before implementing the bypass.

## Pass evidence

query strings cannot evade a route's allowance and callers cannot promote themselves.

## Stretch

outline a trusted-proxy configuration for source IP extraction. Never accept the first arbitrary `X-Forwarded-For` value as verified identity when clients can contact the service directly.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
