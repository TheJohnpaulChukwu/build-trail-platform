"""Passing tests of provided transport, independent of the missing learner algorithm."""
from contextlib import redirect_stderr
import io
import json
import unittest
from harness import parse_line, response, run, serialize_http


class TransportTests(unittest.TestCase):
    def test_clock_rules(self):
        self.assertEqual(parse_line('{"type":"clock","now":2}', 2)["now"], 2)
        for value in [-1, 1, True, None, "2", float("inf"), float("nan")]:
            with self.subTest(value=value), self.assertRaises(ValueError):
                parse_line(json.dumps({"type": "clock", "now": value}), 2)

    def test_rejects_malformed_envelopes_and_headers(self):
        request = {"type": "request", "method": "GET", "target": "/notes", "headers": {}}
        invalid = [[], {**request, "extra": 1}, {**request, "method": "get"},
                   {**request, "target": "/notes\r\n"},
                   {**request, "headers": {"X": "1", "x": "2"}},
                   {**request, "headers": {"X": "bad\nvalue"}},
                   {**request, "headers": {"X": "a" * 1025}},
                   {**request, "headers": {str(i): "a" for i in range(33)}},
                   {**request, "headers": {"X-Demo-Client": "bad identity"}}]
        for value in invalid:
            with self.subTest(value=value), self.assertRaises(ValueError):
                parse_line(json.dumps(value), 0)
        with self.assertRaises(ValueError):
            parse_line('{"type":"clock","now":0,"now":1}', 0)

    def test_valid_header_normalization_and_boundaries(self):
        event = {"type": "request", "method": "GET", "target": "/notes", "headers": {"X-DEMO-Client": "a" * 80, "X-Value": "a" * 1024}}
        self.assertIn("x-demo-client", parse_line(json.dumps(event), 0)["headers"])
        event["headers"]["X-DEMO-Client"] += "a"
        with self.assertRaises(ValueError):
            parse_line(json.dumps(event), 0)

    def test_bad_events_never_call_handler_or_change_clock(self):
        calls = []
        def handler(request, limiter, now):
            calls.append(now)
            return response(200, {"ok": True})
        source = io.StringIO('{"type":"clock","now":10}\nnot json\n' + json.dumps({"type":"request","method":"GET","target":"/notes","headers":{}}) + '\n')
        output = io.StringIO()
        run(handler, None, source, output)
        self.assertEqual(calls, [10])
        self.assertEqual([json.loads(line)["status"] for line in output.getvalue().splitlines()], [400, 200])

    def test_invalid_clock_stops_without_request_response(self):
        output, errors = io.StringIO(), io.StringIO()
        with redirect_stderr(errors), self.assertRaises(SystemExit) as failure:
            run(lambda *args: self.fail("Clock reached handler"), None,
                io.StringIO('{"type":"clock","now":-1}\n'), output)
        self.assertEqual(failure.exception.code, 2)
        self.assertEqual(output.getvalue(), "")
        self.assertEqual(json.loads(errors.getvalue()), {"error": "invalid_clock"})

    def test_oversized_line_is_drained_once(self):
        output = io.StringIO()
        def forbidden(*args):
            self.fail("Malformed input reached handler")
        run(forbidden, None, io.StringIO('x' * 40000 + '\n' + 'bad\n'), output)
        self.assertEqual(len(output.getvalue().splitlines()), 2)

    def test_utf8_length_and_crlf(self):
        result = response(200, {"text": "é"})
        wire = serialize_http(result)
        head, body = wire.split(b"\r\n\r\n", 1)
        self.assertEqual(len(body), int(result["headers"]["Content-Length"]))
        self.assertNotIn(b"\n", head.replace(b"\r\n", b""))
        self.assertNotIn("Retry-After", result["headers"])
        self.assertEqual(response(429, {"error": "rate_limited"}, 1)["headers"]["Retry-After"], "1")


if __name__ == "__main__":
    unittest.main()
