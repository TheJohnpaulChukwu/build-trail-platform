## Before you begin

**Prerequisites:** Complete lessons 1–18; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

So far the program has replayed text fixtures. Now a browser or client should receive actual responses.

## Build

Create a localhost-only demo with `http.server.ThreadingHTTPServer` and a handler. Bind to `127.0.0.1`, use the thread-safe limiter, and keep request handling separate from the algorithm. A real framework can replace this adapter later. Python's [http.server documentation](https://docs.python.org/3/library/http.server.html) describes these classes and notes that this server is not intended for production deployment.

## Response contract

Accepted demo calls return 200. Rate rejection returns 429, a small JSON explanation, `Retry-After: ceil(delay)`, and `Cache-Control: no-store`. Set content type and content length from the actual encoded body. Use 401 for unknown demo credentials and 400 for invalid input. A backend failure will have separate semantics in lesson 24.

## Acceptance

Call the demo repeatedly using `curl -i`; verify five accepted free search requests and then a 429 when time has not replenished a full token. Integration tests inject a frozen clock so that this assertion is deterministic. Verify Bob's independence, health bypass, and correct JSON length.

## Technique

HTTP is an adapter around the core, not the place to reimplement bucket arithmetic. RFC 6585 defines [429 Too Many Requests](https://www.rfc-editor.org/rfc/rfc6585#section-4). RFC 9110 specifies [Retry-After](https://www.rfc-editor.org/rfc/rfc9110.html#name-retry-after), including delay seconds.

## Hint

Avoid taking a monotonic timestamp and presenting it as a calendar date. For local elapsed time, inject `time.monotonic`; its origin is undefined and only differences are meaningful, as described in [Python's time documentation](https://docs.python.org/3/library/time.html#time.monotonic).

## Explain

What can your limiter protect once a request reaches the application? Why does it not by itself solve network-level overload?

## Guided exercise

Implement only one protected endpoint first: `GET /notes`. Connect it to the existing policy and algorithm objects. Add health checks and quiz creation after the first endpoint works.

Test a response body containing a non-ASCII character. Content length must be the number of encoded bytes, not Python characters.

## Pass evidence

actual localhost requests receive the expected status, body, and headers.

## Stretch

replace the standard-library handler with framework middleware. Keep the same core test suite, demonstrating that the algorithm did not depend on the first transport adapter.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
