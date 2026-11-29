## Build a Rate Limiter in Python

You will build a Python rate limiter for **StudyShelf**, a small study app where people search notes and generate practice quizzes. A script that refreshes search hundreds of times should not use everybody else's capacity. An expensive quiz request should consume more allowance than reading a note.

Start with a few lines of Python that count requests. Finish with a reusable limiter, an HTTP demonstration, a shared Redis backend, and evidence showing what happens during bursts, concurrency, and outages. Each lesson introduces a problem that your existing implementation cannot yet handle.

**The learning goal:** explain, implement, test, and compare the important designs. This course teaches the engineering patterns that naturally arise in this project; it does not claim to cover every software engineering pattern or make a deployment production ready automatically.

This is an original course packaged with an independent Python starter and course fixtures. Its lesson numbers and explicit rules belong to this course. ShipThatCode's eight exercises remain a separate compatibility track.

## How to study

Use your existing three-hour weekly rhythm: Tuesday 45 minutes to read and trace an example; Thursday 45 minutes to implement; Sunday 90 minutes to test, debug, and explain. A lesson may span several sessions, particularly concurrency and Redis. Do not use the number of lessons as a deadline.

Before coding, predict the expected output on paper. Implement the smallest behaviour, then test a boundary and a second client. Finish by explaining one tradeoff without looking at the text. Save a small Git commit when the stage works. Keep a short journal with: what changed, what failed, what you learned, and your next action.

When stuck, use three levels of help: first reread the example and draw the stored state; next use the lesson hint; then ask for help with one failing test and your hypothesis. Ask for a complete solution only after an attempt you can discuss.

A stage is complete when its acceptance cases pass, the previous relevant tests still pass, and you can answer its explanation question. Tests are examples of a contract, so add at least one case of your own.

## Your route through the project

| Milestone | Lessons | Working result |
| --- | --- | --- |
| First useful limiter | 1–7 | Separate client allowances, fixed windows, deterministic tests |
| Algorithm laboratory | 8–14 | Five approaches you can implement and compare |
| Application integration | 15–20 | Policies, bounded state, concurrency, HTTP and client behaviour |
| Shared enforcement | 21–25 | Multiple workers, Redis, outages and retry ambiguity |
| Operating and explaining it | 26–30 | Measurements, safe configuration and a final demonstration |

**First stopping point:** finish lesson 7 and demonstrate five allowed requests followed by a rejection, with recovery at the next window. That is a meaningful completed project milestone. Continue when you can explain it.

For a first planning budget, allow roughly 10–18 hours for lessons 1–7, 18–30 for 8–14, 18–30 for 15–20, 20–35 for 21–25, and 12–20 for 26–30. These are planning estimates, not measured course timings. At three hours weekly the full route is a multi-month project; revise the estimate after your first milestone.
