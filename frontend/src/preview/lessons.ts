import counter from "../../../content/public/rate-limiter-python/lessons/01-count-requests-and-make-a-decision.md?raw";
import bucket from "../../../content/public/rate-limiter-python/lessons/11-build-a-token-bucket.md?raw";
import redis from "../../../content/public/rate-limiter-python/lessons/22-implement-an-atomic-redis-fixed-window.md?raw";

/** Curated source excerpts for design review only; this is not the course reader. */
export const lessons = [
  {
    number: "01",
    title: "Count requests and make a decision",
    source: counter,
  },
  {
    number: "11",
    title: "Build a token bucket",
    source: bucket,
  },
  {
    number: "22",
    title: "Implement an atomic Redis fixed window",
    source: redis,
  },
] as const;
export type PreviewLesson = (typeof lessons)[number];
export function excerpt(source: string, heading: string): string {
  const section = source.split(`## ${heading}\n`)[1];
  if (!section) throw new Error(`Missing preview excerpt: ${heading}`);
  return section.split("\n## ")[0]!.trim();
}
