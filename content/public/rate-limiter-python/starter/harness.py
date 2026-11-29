"""Original JSONL replay transport; it does not implement admission or routing."""
import json
import math
import re
import sys


class ClockError(ValueError):
    """A malformed clock is a transport failure, never a request response."""


def _object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON field")
        result[key] = value
    return result


def parse_line(line, now):
    """Validate one bounded event before it can touch learner quota state."""
    if len(line.encode("utf-8")) > 16384:
        raise ValueError("Line too long")
    event = json.loads(line, object_pairs_hook=_object)
    if not isinstance(event, dict):
        raise ValueError("Expected event object")
    if event.get("type") == "clock":
        value = event.get("now")
        if (set(event) != {"type", "now"} or type(value) not in (int, float)
                or value < 0 or value > 1e308 or not math.isfinite(value) or value < now):
            raise ClockError("Invalid clock")
        return event
    if set(event) != {"type", "method", "target", "headers"} or event["type"] != "request":
        raise ValueError("Invalid request fields")
    if not isinstance(event["method"], str) or not re.fullmatch(r"[A-Z]{1,20}", event["method"]):
        raise ValueError("Invalid method")
    if (not isinstance(event["target"], str) or not event["target"].startswith("/")
            or len(event["target"]) > 2048 or any(ord(c) < 32 or ord(c) == 127 for c in event["target"])):
        raise ValueError("Invalid target")
    if not isinstance(event["headers"], dict) or len(event["headers"]) > 32:
        raise ValueError("Invalid headers")
    headers = {}
    for name, value in event["headers"].items():
        lower = name.lower()
        if (not re.fullmatch(r"[A-Za-z0-9-]{1,80}", name) or lower in headers
                or not isinstance(value, str) or len(value) > 1024
                or "\r" in value or "\n" in value):
            raise ValueError("Invalid header")
        headers[lower] = value
    identity = headers.get("x-demo-client", "").strip()
    if identity and not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", identity):
        raise ValueError("Invalid demo identity")
    return {**event, "headers": headers}


def response(status, payload, retry_after=None):
    """Construct content headers; the learner chooses status and retry policy."""
    body = json.dumps(payload, separators=(",", ":"), ensure_ascii=False)
    headers = {"Content-Type": "application/json",
               "Content-Length": str(len(body.encode("utf-8"))), "Cache-Control": "no-store"}
    if retry_after is not None:
        headers["Retry-After"] = str(retry_after)
    return {"status": status, "headers": headers, "body": body}


def serialize_http(result):
    """Optional byte exercise, not a socket server."""
    reasons = {200: "OK", 400: "Bad Request", 404: "Not Found", 429: "Too Many Requests"}
    head = f"HTTP/1.1 {result['status']} {reasons[result['status']]}\r\n"
    head += "".join(f"{key}: {value}\r\n" for key, value in result["headers"].items())
    return (head + "\r\n" + result["body"]).encode("utf-8")


def run(handler, limiter, source=None, destination=None):
    """Replay bounded lines; malformed events emit 400 without calling the core."""
    source = sys.stdin if source is None else source
    destination = sys.stdout if destination is None else destination
    now = 0
    while True:
        line = source.readline(16385)
        if not line:
            break
        oversized = len(line.encode("utf-8")) > 16384
        if oversized and not line.endswith("\n"):
            while True:
                rest = source.readline(16385)
                if not rest or rest.endswith("\n"):
                    break
        try:
            if oversized:
                raise ValueError("Line too long")
            event = parse_line(line, now)
        except ClockError:
            print(json.dumps({"error": "invalid_clock"}), file=sys.stderr)
            raise SystemExit(2)
        except (ValueError, OverflowError, RecursionError):
            result = response(400, {"error": "bad_request"})
        else:
            if event["type"] == "clock":
                now = event["now"]
                continue
            result = handler(event, limiter, now)
        destination.write(json.dumps(result, ensure_ascii=False) + "\n")
