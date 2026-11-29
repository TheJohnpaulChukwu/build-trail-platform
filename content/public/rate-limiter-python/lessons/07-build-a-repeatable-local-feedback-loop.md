## Before you begin

**Prerequisites:** Complete lessons 1–6; review [Preparation](../references/setup.md) and [The shared rules](../references/shared-rules.md) if needed.

**Working rule:** preserve earlier algorithms and tests as you add this lesson. Use the course's explicit contract; [original ShipThatCode fixtures](../references/optional-legacy.md) are an optional, separate compatibility exercise.

## Situation

You need evidence that the first milestone works without the original website.

## Build

Add `unittest` tests in `course_tests/test_fixed_window.py`. Test the core directly with timestamps. Complete `handle(request, limiter, now)` in the provided `main.py`: choose the identity, call the limiter, and use `harness.response`. The independent course fixtures use a five-request limit. Follow the [starter instructions](../starter/README.md) for the JSONL transport contract.

## Run

```bash
python3 -m unittest discover -s course_tests -v
bash run_tests.sh 01
```

The first command runs your cumulative course tests. The second runs the independently authored course adapter fixtures; no external project download is required.

## Acceptance

Core tests cover isolation, exact boundary, rejected requests, and fractional retry delay. The adapter passes the course group 01 fixtures without changing them. Debug output goes to standard error so it does not corrupt HTTP output.

## Technique

Unit tests isolate algorithm logic; fixture tests exercise parsing, identity selection, and response formatting together.

## Hint

If expected and actual responses look identical, inspect bytes and line endings. The optional `serialize_http` helper uses CRLF; primary fixture replay uses JSON lines. Its shell runner is a convenient fixture checker, not a substitute for your own boundary tests.

## Explain

What can a passing public fixture prove? What can it not prove about concurrent requests, malformed inputs, or an unknown hidden test?

## Milestone demonstration

Show Alice's sixth request rejected, Bob still accepted, and Alice accepted at the next boundary. Explain all three results from stored state.

## Guided exercise

Write one test in arrange-act-assert form: arrange a fresh limiter, act by exhausting its allowance, assert rejection and exact retry delay. Then write an adapter test using one case from `fixtures/01_cases.json` and compare the expected output.

Deliberately break the identity mapping while keeping the core unchanged. Your core tests should pass and an integration test should fail. Restore the mapping.

## Pass evidence

both test categories run locally, with their different responsibilities explained in your journal.

## Stretch

inspect a JSON fixture as bytes using `Path(...).read_bytes()`, then inspect `serialize_http` output to recognise `\r\n`. Keep fixture data unchanged.

## Completion checklist

- [ ] I predicted the worked example before running it.
- [ ] I implemented the required behaviour and ran the acceptance cases.
- [ ] I completed the guided exercise and saved the evidence.
- [ ] I added at least one edge case of my own.
- [ ] I can answer the explanation question in my own words.
- [ ] I saved a small commit or a clear progress note.
