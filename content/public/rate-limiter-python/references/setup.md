## Preparation

You need Python 3.10 or newer, a terminal, and an editor. The initial exercises use only the standard library. Redis and an HTTP framework become relevant later.

You should be able to write a function, use a dictionary and a loop, and read a traceback. If these are unfamiliar, first complete three warmups: count words with a dictionary; write a function returning whether a number is below a limit; and write an assertion that deliberately fails. For classes, learn only what lesson 6 needs: an object groups persistent state with the functions that change it.

Download the [standalone starter instructions](../starter/README.md), [limiter scaffold](../starter/limiter.py), [core tests](../starter/course_tests/test_fixed_window.py) and the complete supplied starter file set, preserving subfolders. Use a fresh working folder. No third-party download is required.

Run `python3 --version`, then `python3 -m unittest discover -s course_tests -v` and `sh run_tests.sh 01` from that folder. Initial TODO errors are expected: implement the core in lessons 4–6 and the adapter in lesson 7. The starter README defines the exact expected failures and replay contract.

The supplied `main.py` replays JSON lines from standard input through an unfinished adapter; a clock event changes simulated time. It is not a network server. Keep reusable algorithms in `limiter.py`, core tests in `course_tests/`, adapter tests in `integration_tests/` and original course fixture data in `fixtures/`. Add `policy.py`, `http_app.py`, `redis_backend.py`, `experiments/`, `STUDY_LOG.md` and your project README only when their lessons need them. Keep your original download untouched and save your own working copy; no GitHub account or original website access is required.

Create files only when their lesson needs them. Avoid designing an elaborate framework before you have a working algorithm.
