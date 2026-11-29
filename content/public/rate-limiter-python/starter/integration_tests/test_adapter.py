"""Provided lesson-7 acceptance cases: initially fail until the learner implements handle."""
import io
import json
from pathlib import Path
import unittest
from harness import run
from limiter import FixedWindowLimiter
from main import handle


class AdapterTests(unittest.TestCase):
    def test_course_cases(self):
        root = Path(__file__).resolve().parents[1] / "fixtures"
        cases = json.loads((root / "01_cases.json").read_text())
        expected = json.loads((root / "01_expected.json").read_text())
        for case in cases:
            with self.subTest(case=case["name"]):
                source = io.StringIO("".join(json.dumps(event) + "\n" for event in case["events"]))
                output = io.StringIO()
                run(handle, FixedWindowLimiter(), source, output)
                actual = [json.loads(line) for line in output.getvalue().splitlines()]
                self.assertEqual(actual, expected[case["name"]])


if __name__ == "__main__":
    unittest.main()
