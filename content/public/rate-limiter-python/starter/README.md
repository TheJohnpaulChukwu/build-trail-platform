# Rate limiter practice starter

Use Python 3.10 or newer. No packages, accounts or original website download are needed for lessons 1–7. Save all supplied files into one working folder, keeping the `course_tests`, `integration_tests` and `fixtures` subfolders. Keep an untouched copy. Run commands from your working folder.

```sh
python3 --version
python3 -m unittest discover -s course_tests -v
python3 -m unittest discover -s integration_tests -v
sh run_tests.sh 01
```

The core suite initially has 11 tests: configuration validation passes and 10 tests raise `NotImplementedError`. Implement `FixedWindowLimiter.check` during lessons 4–6. The adapter test has eleven fixture subcases, all initially raising `NotImplementedError`: implement `main.handle` in lesson 7. These are deliberate learner tasks, not installation failures. Seven transport tests pass immediately. Later lessons require your own cumulative tests; these supplied tests do not certify the entire course.

## Lesson 7 contract

`harness.py` supplies parsing, response formatting and a replay loop. `main.py` calls your `handle(request, limiter, now)`. No sockets or real waiting are involved. Feed one JSON object per line to `python3 main.py`:

```json
{"type":"clock","now":10}
{"type":"request","method":"GET","target":"/notes","headers":{"X-Demo-Client":"alice"}}
```

A clock changes simulated time and produces no response. Times are finite, nonnegative and nondecreasing; initial time is zero. Requests have exactly the shown fields. Method is uppercase. Header names are normalized to lowercase and case-insensitive duplicates are invalid. Header values cannot contain CR/LF. Lines are limited to 16 KiB, headers to 32, values to 1024 characters. Malformed requests emit status 400 without calling your adapter or consuming quota. A parsed but invalid clock directive stops replay with a structured stderr error and exit code 2, without emitting a request response.

In `handle`, support only exact GET `/notes`; other valid routes/methods return 404 without calling the limiter. Read `x-demo-client`, strip whitespace and use `anonymous` when empty or absent. Nonempty identities allow 1–80 ASCII letters, digits, underscores and hyphens. The parser validates this; choosing the identity and calling the limiter remain your exercise. This header is untrusted demonstration input, not authentication. Lesson 15 replaces it with server-owned demo credentials.

For an allowed decision, use status 200 and body `{"ok":true}`. For rejection use status 429 and body `{"error":"rate_limited"}`. Use `harness.response` to produce application/json, UTF-8 Content-Length and Cache-Control no-store. Only a rejection includes Retry-After: round the core's fractional seconds upward with `math.ceil`. Invalid routes use `{"error":"not_found"}`. Each result is a dictionary with `status`, `headers` and `body`; the loop emits it as one JSON line. Diagnostics belong on stderr.

The independently authored fixtures test five accepted requests per 60-second aligned window, client isolation, exact boundaries, fractional retry rounding, anonymous identity, malformed input and unsupported routes. Compare status, headers and body bytes, not JSON wrapper key order. Preserve the fixtures while implementing your solution. `serialize_http` optionally creates CRLF HTTP bytes for the formatting exercise; lesson 19 introduces real HTTP.

Keep your algorithm tests separate from adapter tests. Deliberately break identity selection after the core passes: adapter tests should catch it. Save traces and explanations in your own journal. Add files for later lessons only as needed.

See LICENSE.txt for current ownership/distribution terms. This package is prepared for the owner's personal study; public redistribution terms remain unconfirmed.
