"""Lesson 7: connect the core to the provided replay transport."""
from harness import run
from limiter import FixedWindowLimiter


def handle(request, limiter, now):
    """Implement identity, route and Decision-to-response mapping in lesson 7."""
    # The harness validates the envelope before calling this function.
    # See README.md for the route, identity and response contract.
    raise NotImplementedError("Implement the lesson 7 adapter here.")


if __name__ == "__main__":
    run(handle, FixedWindowLimiter())
