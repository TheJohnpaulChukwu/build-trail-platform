"""Acceptance examples for the first milestone; these do not implement the solution."""
import unittest
from limiter import FixedWindowLimiter


class FixedWindowTests(unittest.TestCase):
    def test_first_request(self):
        result = FixedWindowLimiter().check("alice", 10)
        self.assertTrue(result.allowed)
        self.assertEqual(result.remaining, 4)
        self.assertEqual(result.retry_after, 0)

    def test_fifth_passes_sixth_fails(self):
        limiter = FixedWindowLimiter()
        decisions = [limiter.check("alice", 10) for _ in range(6)]
        self.assertEqual([d.allowed for d in decisions], [True] * 5 + [False])
        self.assertEqual(decisions[4].remaining, 0)
        self.assertEqual(decisions[5].retry_after, 50)

    def test_clients_are_independent(self):
        limiter = FixedWindowLimiter()
        for _ in range(5):
            limiter.check("alice", 10)
        self.assertFalse(limiter.check("alice", 10).allowed)
        self.assertTrue(limiter.check("bob", 10).allowed)

    def test_exact_boundary_and_repeated_new_window_calls(self):
        limiter = FixedWindowLimiter()
        for _ in range(5):
            limiter.check("alice", 10)
        self.assertFalse(limiter.check("alice", 59.999).allowed)
        self.assertEqual(limiter.check("alice", 60).remaining, 4)
        self.assertEqual(limiter.check("alice", 60).remaining, 3)

    def test_fractional_retry(self):
        limiter = FixedWindowLimiter()
        for _ in range(5):
            limiter.check("alice", 10)
        result = limiter.check("alice", 59.2)
        self.assertFalse(result.allowed)
        self.assertAlmostEqual(result.retry_after, 0.8)

    def test_large_time_jump(self):
        limiter = FixedWindowLimiter()
        for _ in range(5):
            limiter.check("alice", 10)
        result = limiter.check("alice", 600)
        self.assertTrue(result.allowed)
        self.assertEqual(result.remaining, 4)

    def test_instances_are_independent(self):
        first, second = FixedWindowLimiter(), FixedWindowLimiter()
        for _ in range(5):
            first.check("alice", 10)
        self.assertTrue(second.check("alice", 10).allowed)

    def test_rejections_do_not_postpone_reset(self):
        limiter = FixedWindowLimiter()
        for _ in range(5):
            limiter.check("alice", 1)
        for timestamp in (20, 30, 59):
            self.assertFalse(limiter.check("alice", timestamp).allowed)
        self.assertEqual(limiter.check("alice", 60).remaining, 4)

    def test_one_request_ten_second_window(self):
        limiter = FixedWindowLimiter(limit=1, window=10)
        self.assertTrue(limiter.check("alice", 9).allowed)
        self.assertFalse(limiter.check("alice", 9).allowed)
        self.assertTrue(limiter.check("alice", 10).allowed)

    def test_invalid_configuration(self):
        for limit in (0, -1, True, 1.5):
            with self.subTest(limit=limit), self.assertRaises(ValueError):
                FixedWindowLimiter(limit=limit)
        for window in (0, -1, True, float("inf"), float("nan")):
            with self.subTest(window=window), self.assertRaises(ValueError):
                FixedWindowLimiter(window=window)

    def test_unsupported_cost_does_not_consume(self):
        limiter = FixedWindowLimiter()
        with self.assertRaises(ValueError):
            limiter.check("alice", 10, cost=2)
        self.assertEqual(limiter.check("alice", 10).remaining, 4)


if __name__ == "__main__":
    unittest.main()

